# Backups and data recovery

Maziwa Connect's business is data, so the rule is: **no single failure may lose it** (a bad deploy, a deleted database, a lost server, a provider account problem, a mistake by one of us).

## The plan (3-2-1)

| Copy | Where | Protects against | Speed to restore |
|---|---|---|---|
| 1. Provider snapshots / point-in-time recovery | The database host | Mistakes in the last hours or days | Minutes |
| 2. Encrypted dump every 6 hours | A volume on the backup job | Bad deploy, deleted data, corrupted tables | Minutes |
| 3. The same encrypted dump at **another provider** | S3-compatible storage (Cloudflare R2, Backblaze B2, AWS S3, Wasabi) | Losing the host or its account | An hour or two |

Targets: lose at most **6 hours** of data (RPO), be running again within **a few hours** (RTO). Both depend on the schedule below and on practising the restore.

Every dump is encrypted (AES-256-GCM) on the server **before** it is copied anywhere, so storage providers hold only noise. Keep `BACKUP_ENCRYPTION_KEY` in a password manager too: **without the key a backup cannot be opened.**

Old copies are thinned automatically: all from the last 24 hours, then one a day for 14 days, one a week for 8 weeks, one a month for 12 months. The newest is never deleted.

## Set-up (one time)

1. **Provider backups.** Turn on the database host's own backups (on Railway: enable backups on the Postgres volume, daily at least). If you move to a managed Postgres with point-in-time recovery (Neon, Supabase, AWS RDS), turn that on instead; it is the strongest layer 1.
2. **Offsite storage.** Create a bucket at a provider other than the database host. Create an access key limited to that bucket. Turn on **versioning / object lock** if the provider offers it, so a bad delete cannot erase history.
3. **Backup service.** In Railway add a service from this repo with `RAILWAY_DOCKERFILE_PATH=ops/backup/Dockerfile`, attach a **volume** mounted at `/data`, and set a **cron schedule** (for example `0 */6 * * *`, which is every 6 hours; Tanzania is UTC+3, so this is 03:00, 09:00, 15:00, 21:00 local). Variables:
   `DATABASE_URL` (the private URL), `BACKUP_ENCRYPTION_KEY`, `BACKUP_DIR=/data/backups`, `BACKUP_S3_*` (see `.env.example`).
4. Apply the migration (`npm run db:deploy`): it adds the `BackupRun` table the Backups page reads.
5. Run the job once by hand and check **Platform → Backups** turns green.

## Practise the restore (monthly, and before the 8 Dec demo)

A backup nobody has restored is a hope. Restoring never touches the live database; it refuses to if the two URLs match.

```bash
# 1. Make an empty scratch database (a second Postgres, or a throw-away database on the same server).
# 2. Restore the newest backup into it and check it:
RESTORE_DATABASE_URL=postgresql://.../scratch \
BACKUP_ENCRYPTION_KEY=... BACKUP_DIR=/data/backups \
npm run db:restore -- --latest
```

It checks the file's checksum, decrypts it (a wrong key or a single changed byte is refused), restores, then compares row counts with the counts taken when the backup was made, and prints `RESTORE VERIFIED` or fails. To test the offsite copy instead, add the `BACKUP_S3_*` variables and run `npm run db:restore -- --s3 latest`.

## If the worst happens

1. Stop writes: set the app to maintenance or scale it to zero.
2. Create a new empty database (new host if the old one is gone).
3. `RESTORE_DATABASE_URL=<new database> ... npm run db:restore -- --s3 latest` (or `--latest` from the volume).
4. Read the printed counts. Check a few shops in the app against what you expect.
5. Point `DATABASE_URL` of the app and the backup service at the new database, deploy, and run a backup to start the chain again.
6. Write down what was lost (everything after the backup's time) and tell the affected shops. Under Tanzania's data protection law a loss or exposure of personal data may need to be reported; see `docs/DATA_GOVERNANCE.md`.

## What was tested here

On a real PostgreSQL 16: all migrations applied cleanly in order; a backup of a 330 MB database made a 140 MB encrypted file in 9 seconds and restored in 4 seconds with 2.5 million rows and the counts verified; a wrong key, a changed byte, a changed manifest and pointing at the live database were each refused. **Not tested here:** the Railway service and Dockerfile, the cron schedule, and the offsite upload to a real bucket (no credentials or Docker in this environment). Run the set-up above and the restore drill once to prove them.

## Limits to know

- The dump is a snapshot at one moment, so up to 6 hours of changes can be lost. For less, use a provider with point-in-time recovery.
- Backups hold personal data (farmers' names, phones, payout details). They are encrypted, but treat the key and the buckets as sensitive, and note that the offsite bucket's country matters for cross-border transfer rules.
- Deleting a farmer's data on request does not remove it from older backups at once; they age out under the retention above. Say so in your privacy notice.
