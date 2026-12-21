# Demo script

A 7-minute walk-through for the judges, run on the **deployed** site.
It covers every mandatory CMS item in the brief. Rehearse it once on the deployed stack before judging.

## Before you start

- Run `python manage.py seed_demo --with-analytics` on the deployed API (once), so every screen has content.
- Open two browser windows side by side: the public site, and the dashboard signed in as the **Publisher**.
- Keep a private window ready for the **Editor**, and a phone (or the browser's phone view) for the responsive check.
- Judge logins are listed in the submission form, not in the repo. Locally they are in `DEMO_LOCAL_ACCOUNTS.md`.

## 1. The site (1 minute)

1. Homepage: the hero, featured projects, services, client logos and testimonials.
2. **Work**: filter by service (for example Live Streaming), then open "Harvest Convention 2026 (demo)".
3. Point out that demo content is labelled "(demo)" and declared in `docs/THIRD_PARTY.md`.

## 2. Edit, preview, publish, unpublish (2 minutes)

The key live demo.

1. Dashboard → **Homepage**. Change the hero heading, press **Preview**, then save.
2. Reload the public homepage: the new heading is live.
3. **Projects** → "Ministry Launch Teaser (demo draft)". Edit the summary and press **Preview**. The draft shows in the site's own design, but it isn't public yet.
4. Press **Publish**. Reload **Work** on the public site: the project is there.
5. Press **Unpublish**. Reload: it's gone, and its old address now returns "not found".

## 3. Roles (1 minute)

1. In the private window, sign in as the **Editor**. Open "Volta Water Project (demo, in review)". There is no Publish button.
2. Point out that the server enforces this too. Calling the publish endpoint directly as an Editor returns 403 (show `/api/docs/` if asked).
3. As the Publisher, open the same project and press **Send back** with a note. It returns to draft, and the note is recorded in **Activity**.
4. As the Administrator, show **Users** (invite with a role) and **Activity** (every change, by whom, when).

## 4. Media library (1 minute)

1. **Media → Upload** a photo. Saving without alt text is refused, with a clear message.
2. Add alt text and set the focal point. Show the generated sizes.
3. Attach the photo to a project. Show **Where it's used**.

## 5. Bookings and export (1 minute)

1. On the public site, fill in **Book a project** and submit. Note the reference, for example `BZL-2026-0130`.
2. In the dashboard, open **Enquiries**: the booking is at the top, with its source (for example "Direct" or "Instagram").
3. Change the status to **Quoted**, then **Export** the list to Excel and open the file.
4. Optional: sign in as the **Customer** to show the booking, a message thread and a quote to accept.

## 6. SEO, settings and analytics (1 minute)

1. **Settings**: contact details, social links, the share image. Edit one and show it in the site footer.
2. A project's **SEO** fields: title, description and share image.
3. **Analytics → Insights**: plain-language findings, the booking funnel, top projects and traffic sources. Note that analytics are cookie-free.

## 7. Responsive and accessible (30 seconds)

1. Show the homepage and a project on a phone.
2. Mention the quality gate: every page is tested at four screen sizes with automated accessibility checks on every push.

## If something fails during the demo

- A page doesn't change after publishing: reload once more. No page is cached, so a second load always shows the latest.
- Signed out: sign in again. Sessions end after a day.
- The API is slow on the first request: on a plan that sleeps when idle, open `/api/health/` a minute before judging to wake it.
