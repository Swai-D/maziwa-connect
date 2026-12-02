import fs from "node:fs";
import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";

/** Offsite copy in any S3-compatible storage (AWS S3, Cloudflare R2, Backblaze B2, Wasabi, MinIO). Keep it at a different provider from the database. */
export type S3Config = { bucket: string; prefix: string; client: S3Client };

export function s3FromEnv(env: Record<string, string | undefined>): S3Config | null {
  if (!env.BACKUP_S3_BUCKET) return null;
  const accessKeyId = env.BACKUP_S3_ACCESS_KEY_ID;
  const secretAccessKey = env.BACKUP_S3_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) throw new Error("BACKUP_S3_BUCKET is set but BACKUP_S3_ACCESS_KEY_ID / BACKUP_S3_SECRET_ACCESS_KEY are missing");
  return {
    bucket: env.BACKUP_S3_BUCKET,
    prefix: (env.BACKUP_S3_PREFIX ?? "maziwa/").replace(/^\/+/, "").replace(/([^/])$/, "$1/"),
    client: new S3Client({ region: env.BACKUP_S3_REGION || "auto", endpoint: env.BACKUP_S3_ENDPOINT || undefined, forcePathStyle: !!env.BACKUP_S3_ENDPOINT, credentials: { accessKeyId, secretAccessKey } }),
  };
}

export async function putFile(c: S3Config, file: string, name: string): Promise<void> {
  await c.client.send(new PutObjectCommand({ Bucket: c.bucket, Key: c.prefix + name, Body: fs.createReadStream(file), ContentLength: fs.statSync(file).size }));
}

export async function listNames(c: S3Config): Promise<string[]> {
  const out: string[] = [];
  let token: string | undefined;
  do {
    const r = await c.client.send(new ListObjectsV2Command({ Bucket: c.bucket, Prefix: c.prefix, ContinuationToken: token }));
    for (const o of r.Contents ?? []) if (o.Key) out.push(o.Key.slice(c.prefix.length));
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return out;
}

export async function getFile(c: S3Config, name: string, dest: string): Promise<void> {
  const r = await c.client.send(new GetObjectCommand({ Bucket: c.bucket, Key: c.prefix + name }));
  await pipeline(r.Body as Readable, fs.createWriteStream(dest, { mode: 0o600 }));
}

export async function deleteName(c: S3Config, name: string): Promise<void> {
  await c.client.send(new DeleteObjectCommand({ Bucket: c.bucket, Key: c.prefix + name }));
}
