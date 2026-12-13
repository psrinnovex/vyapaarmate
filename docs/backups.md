# Database backups

Supabase's Free plan keeps no backups we can restore. So every night at 02:30 IST a GitHub
workflow (`.github/workflows/db-backup.yml`) copies the whole database, locks the copy with the
owner's passphrase and keeps it for 30 days as a private download of this repository.

What is copied: every table VyapaarMate writes (`vm`, `vm_migrations` and the older app's
`public` tables). Photos and documents live in Supabase Storage, outside the database; deleting a
photo there is not undone by a database restore.

Sealed values stay sealed in the copy (shop payment keys, authenticator secrets, push tokens;
see `docs/secrets.md`): a restore needs the same `VM_SECRETS_KEY` to open them.

## Turn it on (once)

In GitHub, the repository's Settings, Secrets and variables, Actions, add two repository secrets:

| Secret | Value |
| --- | --- |
| `VM_BACKUP_DATABASE_URL` | The same value as `DIRECT_URL` in Vercel (Supabase session pooler, port 5432) |
| `VM_BACKUP_PASSPHRASE` | A long passphrase (24 characters or more) that you also keep in your password manager |

Without the passphrase no one can open a copy, including us. Then open Actions, Nightly database
backup, Run workflow, to take the first copy now.

## Restore

1. In GitHub open Actions, Nightly database backup, pick the night, and download the file under
   Artifacts (a zip holding `vyapaarmate-db-<date>.dump.gpg`).
2. Open it with the passphrase (gpg comes with Git for Windows; use Git Bash):
   `gpg --output db.dump --decrypt vyapaarmate-db-<date>.dump.gpg`
3. Restore into a new, empty Supabase project first and check it there; never straight over the
   live database:
   `pg_restore --no-owner --no-privileges -d "<new project's session pooler URL>" db.dump`
   One message, `schema "public" already exists`, is expected and harmless.
4. Point Vercel's `DATABASE_URL` and `DIRECT_URL` at the restored project only once it checks out.

Try a restore once a month so the steps are known before they are needed.

## Paid options

Supabase Pro (about USD 25 a month) adds 7 days of daily backups kept by Supabase, and Point in
Time Recovery (from about USD 100 a month) restores to any second. The nightly copy above stays
useful as an off-site copy either way.
