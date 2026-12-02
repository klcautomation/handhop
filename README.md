# HandHop

HandHop is the Southern Indiana job board at <https://handhop.klcautomation.net>.
It is a static site served by GitHub Pages from the `main` branch of this repo.

## How the job board works

The **Nearby jobs** board reads `jobs.json` in the repo root.

- Real jobs (`"example": false`) show first, newest `posted` date first.
- Example jobs (`"example": true`) show after them, with the **Example** badge.
- If `jobs.json` is missing or broken, the site shows the 3 example jobs built
  into `app.js`, so the board is never blank.
- The site asks the server for a fresh `jobs.json` on every visit, so new posts
  show up without anyone clearing their browser. Offline visitors see the last
  copy they loaded.

## Privacy rule (read this first)

`jobs.json` is public. **Only the town identifies a job.** Never put the
homeowner's or business's name, phone number, email address, street address,
ZIP code or a link in any field. Those stay in the Pick a Pro email in the
HandHop inbox and nowhere else.

## Publish a job: one action

When a Pick a Pro request has been reviewed and approved for the board:

1. Open `jobs.json` on GitHub and click the pencil (**Edit this file**).
2. Copy the template below and paste it as the **first** entry, right after
   the opening `[`. Keep the comma after its closing `}`.
3. Fill it in from the request, using the town only:
   - `id`: lowercase words with dashes plus the date, unique, e.g. `gutters-sellersburg-20261130`
   - `title`: short job name, e.g. `Gutter cleaning`
   - `category`: one of `Cleaning`, `Gutters`, `Yard work`, `Handyman`, `Hauling & Junk Removal`, `Local Moving & Delivery`, `Mechanics / Mobile Mechanics`, `Roofing`, `Concrete`, `Fence Building`, `Property maintenance`, `Other`
   - `town`: one of `Charlestown`, `Sellersburg`, `Jeffersonville`, `Clarksville`, `New Albany`
   - `when`: e.g. `This week`, `Saturday morning`
   - `budget`: whole dollars, e.g. `150`, or `null` to show "Quote needed"
   - `posted`: today's date as `YYYY-MM-DD`
   - `detail`: one or two plain sentences about the work, no personal details
   - `example`: always `false` for a real job
4. Click **Commit changes…**, write a message like `Post job: gutters, Sellersburg`,
   leave **Commit directly to the main branch** selected, and commit.

GitHub Pages deploys the change, usually in about a minute. Then reload
<https://handhop.klcautomation.net/#jobs> to see it. (GitHub's servers can
occasionally hold the old copy for up to 10 minutes.)

To take a job down when it's filled, delete its entry (and the comma that
belonged to it) the same way and commit.

You can also edit `jobs.json` on your computer and drag it onto the repo's
**Add file → Upload files** page instead of using the web editor.

### Template entry

```json
  {
    "id": "category-town-YYYYMMDD",
    "title": "Short job name",
    "category": "Handyman",
    "town": "Jeffersonville",
    "when": "This week",
    "budget": null,
    "posted": "YYYY-MM-DD",
    "detail": "One or two sentences about the work. No names, phones, emails or addresses.",
    "example": false
  },
```

### Check before you commit

Run the check from the repo root:

```sh
python3 tools/check_jobs.py
```

It prints `OK ... Safe to publish.` when the file is good. Otherwise it lists
each problem, such as a missing comma, a town that isn't on the list, or text
that looks like an email, phone number or street address. Fix those and run it
again. Only allowed fields pass, so a `name` or `phone` field is rejected.

If you can't run Python where you are (for example, on a phone), ask the
site's technical owner to run the check before you commit. The site also hides
any entry that looks like it has an email or phone number, but the check is the
real gate. A person still has to read each entry, because no script can spot
every name.

## Files

- `index.html`, `styles.css`, `app.js`: the site
- `jobs.json`: the job board
- `sw.js`: the service worker (offline support). Bump `CACHE` when shell files change.
- `tools/check_jobs.py`: the jobs.json check
