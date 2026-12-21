# Local demo accounts

Test sign-ins for running the site on your own machine. They exist only in the local
test database (`Bezaleel-Media-Backend/e2e.sqlite3`), so they don't work on the deployed
site and give no access to anything real. **Never reuse these passwords on the deployed site.**

Every account uses the password **`Bezaleel-e2e-2026!`**.

| Role | Email | Signs in at | What the role can do |
|---|---|---|---|
| Editor | `editor@e2e.test` | `/login` → dashboard | Create and edit drafts, upload media, submit for review, read enquiries. Can't publish, delete or change settings. |
| Publisher | `publisher@e2e.test` | `/login` → dashboard | Everything an Editor can, plus publish, unpublish and reject; edit the homepage and menus; send quotes; export enquiries and analytics; delete content and media. |
| Administrator | `admin@e2e.test` | `/login` → dashboard | Everything, plus site settings, budget bands, users, customers and the activity log. |
| Customer | `customer@e2e.test` | `/login` → `/account` | Their own bookings: the status timeline, messages, quotes (accept or decline), reference files and a review once the project is complete. |

The website's single sign-in page sends each account to its own area by role: staff go to
`/dashboard`, customers to `/account`.

The Customer account comes with one sample booking, `BZL-2026-0001` (a Harvest Convention livestream, marked demo),
that has a staff message and an open quote, so the portal has something to show.

## Running it locally

1. Start the API on port 8000 with the test settings:
   `Bezaleel-Media-Backend/.venv/Scripts/python.exe manage.py runserver 127.0.0.1:8000 --settings=core.settings_e2e`
2. Point the website at it with `web/.env` containing `API_URL=http://127.0.0.1:8000/api/v1`, then run `npm run dev` in `web/`.
3. Open http://localhost:5173/login.

API docs: http://127.0.0.1:8000/api/docs/

## If the accounts are missing

The local database is disposable. Until the `create_e2e_users` command lands (backend
milestone M8), recreate the accounts by asking the backend owner to rerun the local seed.
After M8, this does it:

```powershell
cd Bezaleel-Media-Backend
.venv/Scripts/python.exe manage.py migrate --settings=core.settings_e2e
.venv/Scripts/python.exe manage.py create_e2e_users --settings=core.settings_e2e
```
