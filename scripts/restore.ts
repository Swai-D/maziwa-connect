/**
 * Restore a backup into a SEPARATE database, then check it.
 *
 *     RESTORE_DATABASE_URL=postgresql://.../scratch BACKUP_ENCRYPTION_KEY=... npm run db:restore -- --latest
 *     npm run db:restore -- --file backups/maziwa-20261201T020000Z.dump.enc
 *     npm run db:restore -- --s3 latest          (fetch from the offsite copy)
 *
 * It refuses to write into DATABASE_URL. To bring production back after a disaster, restore into a new database, run the
 * checks, then point the app's DATABASE_URL at it (see docs/BACKUP.md).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pgEnv } from "../src/lib/backup/pgenv";
import { decryptFile, parseKey, sha256File } from "../src/lib/backup/format";
import { parseBackupName } from "../src/lib/backup/retention";
import { getFile, listNames, s3FromEnv } from "../src/lib/backup/s3";

const COUNT_TABLES = ["Organization", "User", "Farmer", "Delivery", "PaymentRequest", "AuditLog"];
const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? undefined : process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : "true";
};

const sameDb = (a: string, b: string) => {
  try {
    const x = new URL(a);
    const y = new URL(b);
    return x.hostname === y.hostname && (x.port || "5432") === (y.port || "5432") && x.pathname === y.pathname;
  } catch {
    return a === b;
  }
};

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv) {
  const r = spawnSync(cmd, args, { env, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.error) throw new Error(`${cmd} could not start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr || "").trim().split("\n").slice(-4).join(" | ")}`);
  return r.stdout;
}

async function main() {
  const target = process.env.RESTORE_DATABASE_URL;
  if (!target) throw new Error("Set RESTORE_DATABASE_URL to an empty scratch database");
  if (process.env.DATABASE_URL && sameDb(target, process.env.DATABASE_URL)) throw new Error("RESTORE_DATABASE_URL is the live database. Restore into a separate database.");
  const key = parseKey(process.env.BACKUP_ENCRYPTION_KEY);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "mzrestore-"));
  try {
    let file = arg("file");
    const dir = path.resolve(process.env.BACKUP_DIR || "backups");
    if (arg("s3")) {
      const s3 = s3FromEnv(process.env);
      if (!s3) throw new Error("BACKUP_S3_* is not configured");
      const names = (await listNames(s3)).filter((n) => parseBackupName(n));
      const want = arg("s3") === "latest" ? names.sort().pop() : arg("s3");
      if (!want) throw new Error("No backups found offsite");
      file = path.join(work, want);
      await getFile(s3, want, file);
      await getFile(s3, `${want}.json`, `${file}.json`).catch(() => undefined);
    } else if (arg("latest")) {
      const last = fs.readdirSync(dir).filter((n) => parseBackupName(n)).sort().pop();
      if (!last) throw new Error(`No backups in ${dir}`);
      file = path.join(dir, last);
    }
    if (!file) throw new Error("Use --latest, --file <path> or --s3 latest");
    console.log(`Restoring ${path.basename(file)}`);

    let manifest: { sha256?: string; counts?: Record<string, number> } = {};
    if (fs.existsSync(`${file}.json`)) manifest = JSON.parse(fs.readFileSync(`${file}.json`, "utf8"));
    if (manifest.sha256 && (await sha256File(file)) !== manifest.sha256) throw new Error("Checksum does not match the manifest: the file is damaged or was changed");

    const plain = path.join(work, "restore.dump");
    await decryptFile(file, plain, key);
    const env = { ...process.env, ...pgEnv(target) };
    run("pg_restore", ["--no-owner", "--no-privileges", "--clean", "--if-exists", "--single-transaction", "--dbname", pgEnv(target).PGDATABASE ?? "", plain], env);

    const sql = COUNT_TABLES.map((t) => `select '${t}', count(*) from "${t}"`).join(" union all ");
    const got: Record<string, number> = {};
    for (const line of run("psql", ["-X", "-A", "-t", "-F", ",", "-c", sql], env).trim().split("\n")) {
      const [t, n] = line.split(",");
      got[t] = Number(n);
    }
    let bad = 0;
    for (const t of COUNT_TABLES) {
      const want = manifest.counts?.[t];
      const ok = want === undefined || want === got[t];
      if (!ok) bad++;
      console.log(`${ok ? "OK " : "BAD"} ${t.padEnd(16)} restored ${got[t]}${want === undefined ? "" : `, expected ${want}`}`);
    }
    if (bad) throw new Error(`${bad} table(s) do not match the counts taken when the backup was made`);
    console.log(manifest.counts ? "RESTORE VERIFIED: every checked table matches the backup's own counts." : "Restored. (No manifest, so counts could not be compared.)");
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`RESTORE FAILED: ${(e as Error).message}`);
  process.exit(1);
});
