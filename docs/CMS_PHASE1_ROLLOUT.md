# CMS Phase 1: how to apply it safely

What this changes in plain words: the text students read now comes from a new table of **versions**
(one per unit and language) instead of straight from the study rows. All existing text is copied
across, so students see exactly what they saw before. New tables for roles, the audit trail and staff
assignments are added. Nothing is deleted or rewritten. Nothing about the screens changes yet.

**Render applies the database migration by itself** when the new code starts
(`db:migrate:deploy` in `render.yaml`). So applying the patch changes your live database. That is
safe because the change is _expand-only_: the old API code keeps working on the new database (tested),
so there is no moment where students see an error. Do the steps below in order.

## Before applying (about 10 minutes, in the Codespace)

1. **Fresh safety copy of the real data.** Type the Neon _direct_ connection string in the terminal
   (never save it in a file), then:
   ```bash
   export DATABASE_URL='postgresql://...your Neon string...'
   pnpm db:export-content
   ```
   Download the new `database/backups/ehp-export-full-...json` and keep it private (it contains student
   data). Do not continue if the command printed an error.
2. **Record what students see now:**
   ```bash
   bash scripts/api-snapshot.sh https://ehp-api.onrender.com/api/v1 snapshots/before
   ```
   (The free API may take a minute to wake up. It prints "Saved N responses".)

## Apply

3. Apply the patch with `scripts/apply-patch.ps1` as usual. Render rebuilds the API and the website.
   In the Render log of the API you should see the migration `20261203100000_cms_revisions` applied and
   then the API starting. Wait until Render says the deploy is live.

## Check (5 minutes)

4. **Record again and compare:**
   ```bash
   bash scripts/api-snapshot.sh https://ehp-api.onrender.com/api/v1 snapshots/after
   bash scripts/api-snapshot.sh --compare snapshots/before snapshots/after
   ```
   Expected last line: `IDENTICAL: N responses compared, no difference.` Any `DIFFERENT` line: stop
   and send it to me.
5. Open the website: sign in, open _The American Scholar_, read a section in English and Bangla, open
   a bookmark. It should look exactly as before. _Tradition and Individual Talent_ must still be hidden
   if you have not published it.

## If something is wrong

- The change is expand-only, so going back is safe: in GitHub revert the commit (or tell me); Render
  redeploys the previous code, which works with the new tables present. The database does not have to
  be undone.
- Last resort for data: the export file from step 1, and Neon's own history (free plan: the last
  6 hours). Restore steps: `docs/BACKUP_AND_RESTORE.md`.

## What is different for you afterwards

- `pnpm db:load-content` now puts new or changed study text in as **drafts**. Text that students
  already see is never changed by it. Run `pnpm db:publish-study -- "<book>" --reviewed-by "Your Name"`
  to make the drafts live (your name is stored with each version, and the action is written to the
  audit trail). Before this change a corrected content file went live immediately; now it waits for
  that step.
- `pnpm db:make-owner -- you@example.com` makes your account the Owner (sign in to the website once
  first). It does nothing visible yet; the admin screens come in later phases.
- `db:export-content -- --content-only` is refused for now (it says so). The default full export is
  the one used for backups and works with the new tables.
