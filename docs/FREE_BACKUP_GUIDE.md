# Free nightly backup

An encrypted copy of the database every night, kept for 90 days, without a paid plan. It only reads from the database.

**What it does not replace:** Supabase Pro also prevents automatic pausing, and restoring there takes one click.

## What you need

- Your GitHub account. A private repository and this small nightly job fit in GitHub's free allowance.
- About 15 minutes for each website. Use **one private repository per website**, each with its own backup password.

## Set it up

1. **Choose a backup password** of 16 or more characters. Save it in a password manager. Without it nobody can open the backups, including you.
2. **Create a new repository** on GitHub, for example `lovewanshi-backup`. Choose **Private**.
3. **Add two files** from this repository:
   - `tools/backup/backup.sh` as `backup.sh`
   - `tools/backup/backup.yml` as `.github/workflows/backup.yml`
4. **Copy the connection string:** Supabase → your project → **Connect** → **Session pooler**. Replace `[YOUR-PASSWORD]` with the database password. If the password has special characters, they must be written in URL form.
5. In the new repository open **Settings → Secrets and variables → Actions**:
   - Secret `DB_URL`: the connection string
   - Secret `BACKUP_PASSWORD`: the backup password
   - Variable `SITE_URL`: the project address, `https://….supabase.co`
6. Open **Actions → Encrypted backup → Run workflow**. A green tick and one file named `encrypted-backup` mean that it worked.

**Never** put the database password or the backup password in a chat, an email or a file in a repository.

If you do not know the database password, do not reset it before checking what uses it. The website itself does not use it.

## What is saved

| Saved | Not saved |
|---|---|
| All business data, rules and functions | Private uploads: documents, booking photos, profile pictures |
| Sign-in accounts, with their scrambled passwords | Supabase settings, email templates, Edge Functions and secrets |
| Scheduled jobs and row counts | |
| Public photos | |

The job stops if the repository is not private.

## Look after it

- **Every month:** check that last night's run has a green tick. GitHub emails you when a run fails.
- **Every month:** download one file to an external drive. GitHub deletes files after 90 days.
- **Before every database change:** run it once by hand and wait for the green tick.
- **Every 3 months:** have a developer restore one copy into an empty test database and compare it with `rows.txt`.

## Open a backup

This asks for the backup password and unpacks the files into the current folder:

```bash
gpg -d backup-YYYYMMDD-HHMM.tar.gz.gpg | tar xz
```

A restore is a developer's job. Restore into a new project, never over the live one, and keep automations off there.
