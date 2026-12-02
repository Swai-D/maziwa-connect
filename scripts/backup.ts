/**
 * Encrypted database backup. Run on a schedule (see docs/BACKUP.md):
 *
 *     npm run db:backup
 *
 * Needs: DATABASE_URL, BACKUP_ENCRYPTION_KEY (openssl rand -hex 32), BACKUP_DIR (a mounted volume).
 * Optional offsite copy: BACKUP_S3_BUCKET + BACKUP_S3_ACCESS_KEY_ID + BACKUP_S3_SECRET_ACCESS_KEY (+ _ENDPOINT, _REGION, _PREFIX).
 * Exit code 0 = saved (and copied offsite when configured), 1 = no backup was made, 2 = saved locally but the offsite copy failed.
 */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pgEnv } from "../src/lib/backup/pgenv";
import { decryptFile, encryptFile, parseKey, sha256File } from "../src/lib/backup/format";
import { backupName, toDelete } from "../src/lib/backup/retention";
import { deleteName, listNames, putFile, s3FromEnv } from "../src/lib/backup/s3";

const COUNT_TABLES = ["Organization", "User", "Farmer", "Delivery", "PaymentRequest", "AuditLog"];

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv) {
  const r = spawnSync(cmd, args, { env, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.error) throw new Error(`${cmd} could not start: ${r.error.message}. Is the PostgreSQL client installed (version 16 or newer)?`);
  if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr || "").trim().split("\n").slice(-3).join(" | ")}`);
  return r.stdout;
}

/** Row counts at the moment of the dump, stored in the manifest so a restore can be checked against them. */
function counts(env: NodeJS.ProcessEnv): Record<string, number> {
  const out: Record<string, number> = {};
  const sql = COUNT_TABLES.map((t) => `select '${t}', count(*) from "${t}"`).join(" union all ");
  for (const line of run("psql", ["-X", "-A", "-t", "-F", ",", "-c", sql], env).trim().split("\n")) {
    const [t, n] = line.split(",");
    out[t] = Number(n);
  }
  return out;
}

function recordRun(env: NodeJS.ProcessEnv, r: { startedAt: Date; status: "OK" | "FAILED" | "OFFSITE_FAILED"; file?: string; bytes?: number; sha256?: string; offsite: boolean; error?: string }) {
  try {
    const q = (v: string | undefined) => (v === undefined ? "NULL" : `'${v.replace(/'/g, "''").slice(0, 500)}'`);
    run("psql", ["-X", "-q", "-c", `insert into "BackupRun" ("id","startedAt","finishedAt","status","file","bytes","sha256","offsite","error") values ('${crypto.randomUUID()}','${r.startedAt.toISOString()}',now(),'${r.status}',${q(r.file)},${r.bytes ?? "NULL"},${q(r.sha256)},${r.offsite},${q(r.error)})`], env);
  } catch (e) {
    console.error("Could not record the run in the database (the backup itself is unaffected):", (e as Error).message);
  }
}

async function main() {
  const startedAt = new Date();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const key = parseKey(process.env.BACKUP_ENCRYPTION_KEY);
  const dir = path.resolve(process.env.BACKUP_DIR || "backups");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const env = { ...process.env, ...pgEnv(url) }; // the password goes in the environment, not in the command line
  const name = backupName(startedAt);
  const plain = path.join(dir, `.${name}.partial`);
  const file = path.join(dir, name);
  let bytes = 0;
  let sha = "";
  try {
    const rowCounts = counts(env);
    const version = run("pg_dump", ["--version"], env).trim();
    run("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", "--file", plain], env);
    await encryptFile(plain, file, key);
    // A backup nobody has read back is a hope, not a backup: decrypt it once to prove the key and file are good.
    const check = `${plain}.check`;
    await decryptFile(file, check, key);
    fs.rmSync(check, { force: true });
    bytes = fs.statSync(file).size;
    sha = await sha256File(file);
    fs.writeFileSync(`${file}.json`, JSON.stringify({ format: 1, file: name, createdAt: startedAt.toISOString(), bytes, sha256: sha, pgDump: version, counts: rowCounts }, null, 2), { mode: 0o600 });
  } catch (e) {
    recordRun(env, { startedAt, status: "FAILED", offsite: false, error: (e as Error).message });
    throw e;
  } finally {
    fs.rmSync(plain, { force: true });
  }

  // Thin out old local copies.
  const local = fs.readdirSync(dir);
  for (const n of toDelete(local, new Date())) {
    fs.rmSync(path.join(dir, n), { force: true });
    fs.rmSync(path.join(dir, `${n}.json`), { force: true });
  }

  let offsite = false;
  let offsiteError: string | undefined;
  try {
    const s3 = s3FromEnv(process.env);
    if (s3) {
      await putFile(s3, file, name);
      await putFile(s3, `${file}.json`, `${name}.json`);
      offsite = true;
      for (const n of toDelete(await listNames(s3), new Date())) {
        await deleteName(s3, n);
        await deleteName(s3, `${n}.json`);
      }
    }
  } catch (e) {
    offsiteError = `Offsite copy failed: ${(e as Error).message}`;
  }
  const status = offsiteError ? "OFFSITE_FAILED" : "OK";
  recordRun(env, { startedAt, status, file: name, bytes, sha256: sha, offsite, error: offsiteError });
  console.log(JSON.stringify({ status, file: name, bytes, sha256: sha, offsite, error: offsiteError ?? null }));
  process.exit(offsiteError ? 2 : 0);
}

main().catch((e) => {
  console.error(`BACKUP FAILED: ${(e as Error).message}`);
  process.exit(1);
});
