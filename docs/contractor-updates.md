# HandHop contractor update notifications

Branch: feat/contractor-update-notifications (staging only).

When HandHop ships an update, contractors hear about it in two places:

1. In the crew app (/app/): a one-time "HandHop updates" notice pops up the next time a signed-in crew opens the app, and an "Updates" row in More reopens the full history.
2. By email: a bilingual draft (English and Spanish) that a person reviews and Jacob approves before anything is sent.

Both read the same file: `app/data/releases.json`.

## The release manifest

`app/data/releases.json` lists releases newest first. Each release has:

- `id`: unique, sorts after every older id. Use the ship date `YYYY-MM-DD`; for a second release on the same day use `2026-12-25-b`.
- `date`: ship date, shown to contractors.
- `shippedIn`: the main commits that shipped it (for our own tracking, not shown).
- `title.en` / `title.es`
- `items[]`: each with `en.title`, `en.body`, `es.title`, `es.body`.

The newest id decides the popup. The app stores the newest id a crew has closed under
`hh-updates-seen:<user id>:<workspace id or default>` in localStorage (fallback `hh-updates-seen:device`).
If the newest id differs from the stored one and is newer, the notice pops up once.

## The 3-step release workflow

1. **Add one entry** to the top of `app/data/releases.json` with a newer id, plain English, and formal usted Spanish. Say what changed and how it helps the crew. Follow the copy rules below. Run `node scripts/render-release-email.mjs` to check the manifest; it stops with a clear message if the order, ids, or translations are wrong.
2. **Merge and deploy** the branch (Bruce or Jacob approval, as usual). After GitHub Pages publishes, every signed-in crew sees the notice once on their next visit to /app/. The notice never shows on the sign-in, password, create-workspace, or paywall screens.
3. **Draft the email and get Jacob's approval.** Run:

   ```
   node scripts/render-release-email.mjs --out /workspace/klc/handhop-contractor-updates-2026-12-25/drafts
   ```

   It writes `release-<id>-en.txt`, `release-<id>-en.html`, `release-<id>-es.txt`, `release-<id>-es.html` and `APPROVAL.txt`.
   Nothing is sent. Hand the drafts to Bruce for Jacob's yes. Only after Jacob approves the copy, the recipient list, the From address, and the footer mailing address does anyone send it.

Other options: `--release <id>` renders an older release, `--all` renders every release, `--manifest <path>` points at another manifest.

## Who gets the email

Active contractor logins live in Supabase (auth users linked to workspaces through memberships). Pull the recipient list read-only at send time, skip test accounts and anyone who asked to stop updates, and never commit addresses to the repo.

## Copy rules

- No emojis. No em-dashes or en-dashes.
- Do not call HandHop "new" and do not say it is only starting out.
- No competitor names.
- KLC domain links only, behind friendly labels.
- Spanish: Latin American, formal usted, "cuadrilla".
- Footer: KLC Automation LLC, Louisville / Southern Indiana, plus the mailing address placeholder `[PO BOX ADDRESS - PENDING]` until Jacob gives the PO box number. Never the retired street address.
