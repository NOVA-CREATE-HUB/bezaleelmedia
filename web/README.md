# Bezaleel Media Production: frontend

The public website for Bezaleel Media Production. React 19 and TypeScript on React Router 7 with server rendering, styled with Tailwind 4. Content comes from the team's Django API (`../Bezaleel-Media-Backend`), called only from our server.

## Setup

You need Node 22 or newer.

```bash
cd web
npm install                  # also turns on the shared pre-push hook
cp .env.example .env
npx playwright install chromium   # once, for the e2e tests
```

Run it in two terminals:

```bash
npm run mock-api   # stand-in API with demo data on :4010, until the backend is up
npm run dev        # the site on http://localhost:5173
```

When the Django backend is running, point `API_URL` in `.env` at it instead of the mock API.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run mock-api` | Demo API from `mock-api/fixtures` |
| `npm run typecheck` | Route types and TypeScript |
| `npm run lint` | ESLint |
| `npm run test:unit` | Vitest unit tests (files ending `.test.ts`) |
| `npm run test:e2e` | Playwright at phone, tablet, laptop and large-screen sizes |
| `npm run build` | Production build into `build/` |
| `npm run gate` | All of the above; the pre-push hook runs this |

## How the code is laid out

```
app/
  root.tsx               page frame: header, footer, site settings, error page
  routes.ts              every URL and the module that renders it
  routes/                one module per page (loader, meta, component)
  components/layout/     header, menu, footer, links
  components/media/      responsive images and, later, video
  lib/api/               the API client (server only) and response shapes
  lib/env.server.ts      every environment value, read in one place
  lib/seo.ts             page titles and share tags from the CMS SEO fields
  styles/app.css         design tokens: colours, type, spacing, motion
mock-api/                demo API and its fixtures
tests/e2e/               Playwright specs and shared checks
```

Rules that keep it maintainable:

- **The browser never calls the backend.** Loaders run on our server and call the API through `lib/api/client.server.ts`. Django needs no CORS, and its address stays private.
- **Every response is checked against its shape** in `lib/api/schemas.ts`. If the backend changes a field, the page fails with a message naming the field, not with half a page.
- **Field names match the backend's**, in snake_case.
- **Components use design tokens and shared classes only**: colours like `bg-ink`, `text-fg-2`, `bg-lime`; classes like `.w`, `.sheet`, `.h1`, `.h2`, `.h3`, `.sub`, `.eb`, `.btn`, `.btn-lime`, `.pill`, `.card`; spacing like `var(--gap)`. Never raw colours or pixel sizes. The interim look follows the team's reference site (lenslyst.com) until the UI designer's Figma lands; then the tokens change in `styles/app.css` and everything follows.
- **A page that opens on the dark hero** exports `handle = { navTone: "dark" }` and marks the hero `data-nav-tone="dark"`, so the navigation pills start light-on-dark.
- **Loaders that look anything up by address use `requestPath(request)`** (`lib/request-path.ts`). When someone navigates inside the site, React Router fetches `/services.data` rather than `/services`, so reading `request.url` directly finds the wrong page.
- **Every image goes through `ResponsiveImage`**, so it always gets the right size per screen, alt text and the editor's focal point.

## Testing

Every e2e test runs at four sizes: 390 × 844 (phone), 820 × 1180 (tablet), 1440 × 900 (laptop) and 2560 × 1440 (large screen). On each page it checks:

- nothing sticks out past the screen edge
- the page passes WCAG 2.1 AA checks with axe
- there are no browser errors

The suite builds the site once and serves it against the mock API on its own ports (`E2E_PORT`, `E2E_API_PORT`). It never reuses a server that's already running. It runs with reduced motion, so animations hold still for the checks.

`E2E_CHANNEL=chrome` runs the suite on your installed Chrome instead of Playwright's own browser (handy if `npx playwright install` is slow). Keep the workers low then, because installed Chrome can hang when many copies run at once: `E2E_CHANNEL=chrome E2E_WORKERS=4 npm run gate`. The same variables work for the pre-push hook: `E2E_CHANNEL=chrome E2E_WORKERS=4 git push`.

**When you add a page:**
- add its path to `PUBLIC_PAGES` in `tests/e2e/helpers.ts`
- add its fixture to `mock-api/`
- add a spec for whatever the page lets people do

## Deploying

The site deploys on Vercel with `web/` as the project's root directory. We stay on React Router 7 because Vercel's React Router support (`@vercel/react-router`) covers version 7 only. Its preset is applied only when `VERCEL` is set, which Vercel does during its builds, so local builds keep `build/server/index.js` for `npm start` and the e2e suite. To check a Vercel-style build locally, run `VERCEL=1 npx react-router build`.

## Git

- Branch from `main`, and open a pull request into `main`.
- Stage files by name; never use `git add -A`.
- Write commit subjects as plain sentences, like `Portfolio filters by service`.
- The shared pre-push hook (`../.githooks/pre-push`) runs the backend gate and `npm run gate` on every push. Fix whatever it finds before pushing.
