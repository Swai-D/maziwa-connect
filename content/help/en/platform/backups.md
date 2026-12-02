---
title: Backups
summary: Check that the automatic encrypted backups are running and healthy.
keywords: backup, restore, data, recovery, offsite, encrypted
order: 4
roles: PLATFORM_ADMIN
---
## What this page tells you

Whether the last automatic backup of the whole database worked, when the last good one was made, and whether a second copy reached storage at another provider.

## What the colours mean

- **Green:** the last run saved and copied offsite.
- **Amber:** saved on the server, but the second copy failed. If the server is lost, so is the only copy. Fix it soon.
- **Red:** the last run failed, or there is no good backup in the last 12 hours. Check the backup job.

> A backup only counts if it can be restored. Test one regularly into a separate database, as described in the backup guide in the project's docs.
