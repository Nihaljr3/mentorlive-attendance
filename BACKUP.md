# Backups (free plan)

Supabase's free plan has no automatic backups, so `.github/workflows/backup.yml` makes one every night
(about 2:30 AM IST) and keeps it for 30 days as an encrypted file in GitHub Actions. The repository is private
and the file is also encrypted with `BACKUP_PASSPHRASE`.

## One-time setup (you)
1. Supabase dashboard (production project) > **Connect** > **Session pooler** > copy the connection string
   (`postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-...pooler.supabase.com:5432/postgres`).
   Replace `[YOUR-PASSWORD]` with the database password (reset it under Project Settings > Database if you do not have it).
2. GitHub repo > **Settings > Secrets and variables > Actions > New repository secret**:
   - `SUPABASE_DB_URL` = that connection string
   - `BACKUP_PASSPHRASE` = a long random passphrase (e.g. 5 random words + numbers). **Save a copy in your password manager.**
3. GitHub repo > **Actions > Database backup > Run workflow**. It should finish green in about 2 minutes.

## What is and is not backed up
- Backed up: all app data (employees, attendance, leave, settings, audit log) and the logins (best effort).
- NOT backed up: leave document files in Supabase Storage (only their names are in the database).
- GitHub switches off scheduled workflows after 60 days with no commits. If the repository goes quiet, open
  Actions and re-enable it (GitHub emails a warning first). A failed backup also sends an email to the repo owner.

## Download and open a backup
1. GitHub > **Actions > Database backup >** pick a run > **Artifacts** > download the zip.
2. Decrypt (needs `gpg`, included with Git for Windows):
   ```
   gpg --batch --pinentry-mode loopback --passphrase "YOUR PASSPHRASE" -o app.dump -d mentorlive-app-YYYY-MM-DD.dump.gpg
   ```
3. List what is inside: `pg_restore --list app.dump`

## Restore (disaster only; not tested yet, so test once on a spare project)
Restoring is delicate because of the database safety triggers. Do not do it alone: ask Claude or a developer.
The outline: create a new Supabase project, apply the migrations in `supabase/migrations`, then load the data with
`pg_restore --data-only --no-owner --disable-triggers --schema=public --schema=private app.dump`.
