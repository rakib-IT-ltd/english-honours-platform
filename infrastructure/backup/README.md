# Backup foundations (build step 2)

Reviewable setup for the production backup system described in
[`docs/BACKUP_ARCHITECTURE.md`](../../docs/BACKUP_ARCHITECTURE.md) and ADR 0010.

**Status: written for the owner's review. Not run. Nothing exists in Google Cloud yet.**

## What `setup-foundations.sh` creates (only in the project `ehp-backups`)

| Item                                         | Setting                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bucket `gs://ehp-backups-<project number>`   | Singapore, Standard class, private (public access prevention on), uniform access, 30-day soft delete, 14-day **unlocked** retention, lifecycle: `daily/` 14 d, `weekly/` 56 d, `monthly/` 365 d. `milestones/`, `verification/`, `recovery/` have no automatic deletion. |
| Key ring `ehp-backup-ring`, key `backup-key` | Software protection, encryption purpose, rotates every 90 days, destroyed versions wait 30 days. Key material cannot be exported.                                                                                                                                        |
| Service account `sa-backup`                  | May create new objects in the bucket and wrap (encrypt) with the key. Cannot read, overwrite or delete backups, and cannot unwrap.                                                                                                                                       |
| Service account `sa-verify`                  | May read backups and unwrap with the key, and create objects only under `verification/`. Cannot delete or change backups.                                                                                                                                                |
| Service account `sa-scheduler`               | Created now; receives permission to start the two jobs when those jobs exist (later steps).                                                                                                                                                                              |
| The two owner accounts                       | Also get permission to unwrap (decrypt) with the key, so a human restore drill works. (Basic Owner does not include it.)                                                                                                                                                 |
| Audit logs                                   | Data-access logging for Cloud Storage and Cloud KMS: every download and every unwrap is recorded.                                                                                                                                                                        |

It does **not** create jobs, schedules, secrets, alerts, service-account keys, or a retention lock, and it
changes nothing in the application's project, Neon, Render or GitHub.

## Safety checks (it stops if any fails, before changing anything)

1. `--project` must be exactly `ehp-backups`. The application's Firebase project is refused by name.
2. `gcloud`'s current project must also be `ehp-backups`.
3. You must be signed in as one of the two owner accounts you list in `EHP_OWNERS`.
4. The project's Owners must be exactly those two accounts; no other person, group or public principal may
   have any role on it; no Editor role may exist.
5. Billing must be linked (checked in `--apply` before any billable service is enabled).
6. `--apply` asks you to type the project ID. Anything else cancels.

It is safe to run again (idempotent). The destructive or irreversible things are never done by it.

## How to run it (Google Cloud Shell, signed in as the OWNER account)

Cloud Shell is the terminal icon at the top right of the Google Cloud console; it already has `gcloud`.

```bash
gcloud config set project ehp-backups
git clone https://github.com/rakib-IT-ltd/english-honours-platform.git
cd english-honours-platform
export EHP_OWNERS="owner-account@gmail.com,break-glass-account@gmail.com"   # your two real addresses

bash infrastructure/backup/setup-foundations.sh --project ehp-backups            # 1. plan: changes nothing
bash infrastructure/backup/setup-foundations.sh --project ehp-backups --apply    # 2. only after you approve
bash infrastructure/backup/setup-foundations.sh --project ehp-backups --check    # 3. report to send back
```

Notes:

- The first time, Cloud Shell asks you to authorize `gcloud`; approve it as the owner account.
- Never paste passwords, keys or connection strings into Cloud Shell for this step; none are needed.
- The `--check` report contains no secrets and is what you send back for review.

## What is tested

The script's checks and modes were tested against a stand-in `gcloud` (no real Google Cloud project): every
safety refusal, plan mode changing nothing, apply mode order (including stopping when billing is not
linked, before any billed service is enabled), re-running with existing resources, and the audit-log policy
edit keeping all existing access. The real commands are first exercised when the owner runs `--apply`, so
plan first, read the output, and expect to send back any error text verbatim.

## What comes next (separate steps, each reviewed first)

Backup job, verify job, monitoring and alerts, dry runs, paid Neon plan, first real backup and drill, sign-off.
