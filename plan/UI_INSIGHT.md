# UI insight: what we need from the UI designer

For: the UI designer · From: the Bezaleel hackathon team (frontend + backend) · Last updated: 2026-12-21

This document explains what we're building, who it's for, what screens and states need designing, the rules the design has to meet, and how to hand it over so it drops straight into the code. If something here conflicts with your design instinct, say so: we'd rather change the plan than ship something generic.

---

## 1. Why your work decides the result

The hackathon is judged out of 100. **75 of those marks depend directly on design:**

| Criterion | Marks | What judges look for |
|---|---|---|
| Visual design and aesthetics | **30** | Brand alignment, visual hierarchy, typography, imagery, layout, detail, **absence of generic AI design** |
| User experience | **20** | Navigation, clarity, accessibility, interactions, ease of completing key tasks |
| Responsiveness | **15** | Mobile, tablet, desktop and large-screen layouts; adaptive media and navigation |
| Creativity and originality | **10** | Distinctive concepts, brand storytelling, purposeful innovation |
| Functionality and CMS | 25 | Working features and an **intuitive CMS**, so dashboard design counts here too |

**The "no AI slop" rule is scored.** These lose marks: generic templates, repetitive card layouts, excessive effects, irrelevant imagery, meaningless copy, and broken or placeholder features. Use design and motion intentionally.

## 2. The client and the brief

**Bezaleel Media Production** is a creative media production company in Accra: visual storytelling, professional media production, consultancy and strategic personal branding. Its services:

1. Videography and cinematography
2. Photography
3. Live streaming
4. Documentaries
5. Commercial and corporate production
6. Consultancy
7. Celebrity and political branding
8. Event coverage

**The site's two jobs:** show the work so it earns client confidence, and turn visitors into **qualified project enquiries and bookings**.

**Design direction from the brief:** *premium, cinematic, editorial and immersive.* Strong photography, typography and purposeful motion, **while preserving accessibility and loading speed.**

The full brief is in `plan/03_Bezaleel_Media_Production_Hackathon_Brief.docx`.

## 3. Who you're designing for

| User | Needs from the design |
|---|---|
| **Prospective client** (businesses, churches, event organisers, campaigns, public figures, individuals) | Understand what Bezaleel does in seconds, see proof (work, reels, testimonials), and book with confidence |
| **Returning client or referral** | Arrive on a shared link, find what they need fast, reach the team (WhatsApp, phone, email), book again |
| **Event attendee or fan** | Watch reels and project videos, browse galleries |
| **Journal reader, press or partner** | Read news and the About story, share pages |
| **Visitor using assistive technology** | Use everything by keyboard and screen reader, with reduced motion |
| **Customer with an account** | Follow a booking: status, messages, quotes, files, leave a review |
| **Editor** (content or social media staff) | Write drafts, upload media, preview, submit for review, handle enquiries, see how content performs |
| **Publisher** (creative lead or studio manager) | Publish and unpublish, edit the homepage and menus, send quotes, export |
| **Administrator** (owner or operations lead) | Settings, users and roles, analytics digest, activity log |

Staff are **non-technical**. The dashboard must feel calm and obvious, with no jargon.

## 4. What we need from you (deliverables)

| # | Deliverable | Notes |
|---|---|---|
| 1 | **Figma file** with pages: Foundations, Components, Public site, Customer portal, Dashboard, Prototypes, Handoff | Shared with edit or dev-mode access for the frontend developer |
| 2 | **Design tokens** (see §6) named in Figma variables, with light and dark modes where used | These replace the interim values in `web/app/styles/app.css` one-to-one |
| 3 | **Component library** with variants and states (see §9) | Auto-layout, so behaviour at different widths is clear |
| 4 | **Every screen in §7 at four widths:** 390, 820, 1440 and 2560px | Our automated tests run every page at exactly these sizes |
| 5 | **All states** for each screen (see §10) | Loading, empty, error, success, disabled by role |
| 6 | **Clickable prototypes** for the key journeys (see §8) | Used in the judges' demo story |
| 7 | **Motion spec** (see §13) | Durations, easing, what moves and why, plus reduced-motion versions |
| 8 | **Brand assets:** logo as SVG (light and dark versions), favicon set, social share image template (1200 × 630) | We only have a PNG logo (`web/public/bezaleel-logo.png`) |
| 9 | **Image direction:** aspect ratios per slot and art-direction notes (see §12) | So editors know what to upload and the focal point works |
| 10 | **Copy direction and microcopy:** headings, buttons, empty states, error tone | Real words, not lorem ipsum |
| 11 | **Font and asset licences** list | For the brief's third-party declaration |
| 12 | **Exported design files** for submission | The brief asks for "design files where applicable" |

## 5. How your work reaches the code

- The frontend is **React + Tailwind 4**. Every component reads only **design tokens and a small set of shared classes**, never raw colours or pixel values.
- An **interim look** is live now, modelled on the team's reference site (lenslyst.com): a light floor with a white sheet, a dark hero with a lime glow, Manrope headings, IBM Plex Mono labels, frosted pill navigation and a single easing curve. **Your Figma replaces it.** We change the token values and the whole site follows. You're free to depart from the interim look completely.
- So please **name and structure tokens as in §6.** Anything that can't be expressed as a token (a special layout, an effect) should be annotated in the Handoff page.
- **Fonts must be web-licensed and self-hostable** (we serve them ourselves, without Google Fonts calls). Tell us each font's licence.

## 6. Design tokens we need

The current token names are shown so you can map your values onto them. Add new tokens freely, and tell us their names.

| Group | Current tokens (interim values) | What to provide |
|---|---|---|
| Light surfaces | `floor` #f5f5f5, `sheet` #ffffff, `panel` #f5f5f5, `line` #e5e5e5, `line-2` #d4d4d4 | Page background, raised surfaces, dividers |
| Text on light | `fg` #171717, `fg-2` #6b6b6b | Primary and secondary text (secondary must still pass AA) |
| Dark surfaces | `ink` #0a110c, `ink-tile` #26302a, `d-fg` #ecf0ea, `d-fg-2` #a6afa7, `d-line` #232a24 | Hero and closing panels, text and lines on dark |
| Accent | `lime` #c5f45e, `lime-hover` #bdee52 | The one brand accent and its hover |
| Signal | `rec` #ff4d3d | A "recording" red used sparingly |
| Status (new) | — | Draft, in review, published, new enquiry, quoted, booked, completed, error, success, warning: each with text and background that pass contrast |
| Data visualisation (new) | — | 6–8 categorical series colours (colour-blind safe), a sequential ramp, positive/negative for trends |
| Typography | `font-sans` Manrope, `font-mono` IBM Plex Mono, `font-editorial` Cormorant Garamond italic | Families, plus a type scale: display, h1, h2, h3, body, small, label/eyebrow, with size, line height, weight and tracking at each breakpoint |
| Radius | `radius-sheet`, `radius-card` (fluid) | Surface, card, button, input, pill radii |
| Spacing | `gap` (fluid section gap), nav offset and height | A spacing scale and section rhythm |
| Motion | `ease-soft`, `ease-io` | Easing curves and duration steps (§13) |
| Breakpoints | Tailwind defaults + `3xl` at 120rem (1920px) | Confirm or adjust; designs at 390 / 820 / 1440 / 2560 |
| Elevation | — | Shadows or blur for overlays, menus, modals |

## 7. Screens to design

### A. Public website

| Screen | Contents (data the backend provides) |
|---|---|
| **Header and footer** | Logo, main menu (up to 7 items, one level of sub-items), footer menu, contact (email, phone, WhatsApp, address, map link), social links (Instagram, YouTube, Facebook, X, TikTok, LinkedIn, Vimeo; any may be missing). Nav sits light-on-dark over a dark hero, then switches tone on scroll |
| **Home** | Hero (heading, subheading, showreel video + poster, primary and secondary call to action); section headings and intros, all editable; featured services; featured projects; clients; testimonials; latest 3 journal posts; booking call to action |
| **Services** | Ordered list of the 8 services: title, summary (≤ 300 characters), cover image |
| **Service detail** | Title, summary, cover, flexible body (blocks, §11), selected projects, testimonials |
| **Portfolio** | Paginated project grid; filters by service and by medium (photo / video / mixed); each card shows title, client, services, medium, year, location, cover, featured, demo label. **Avoid the generic three-column card grid**: give it rhythm |
| **Case study** | Title, client, services, medium, year, location, summary, flexible body, gallery, videos, credits (role + name), testimonial, related projects |
| **Showreel** | List of reels with the main reel first; poster, title, duration; the player loads only when someone presses play |
| **Clients and testimonials** | Client logos (name, sector, website); testimonials (quote, name, role, company, photo, linked project) |
| **Journal** | Paginated posts: title, excerpt, cover, date, author, reading time |
| **Journal post** | Title, cover, author, date, reading time, flexible body |
| **About** (and any CMS page) | Title, intro, flexible body |
| **Book a Project** | Form: name, email, phone (Ghana format), service, preferred date (optional), location, budget band, description (20–3000 characters), consent checkbox. Intro text from the CMS. **Success screen showing a booking reference** such as `BZL-2026-0042`, with an invitation to create an account |
| **Contact** | Lighter form: name, email, phone, message, consent; success state |
| **404** | A real "not found" page with a way home |
| **Preview banner** | Draft content shown to staff with a clear "Preview: not published" banner |
| **Demo label** | Demonstration content must be visibly labelled (the brief requires it). Design a subtle but clear tag |

### B. Customer portal (`/account`)

| Screen | Contents |
|---|---|
| Sign up / sign in | Name, email, phone, password; link to reset; "booked as a guest? create an account" path |
| Verify email | Sent, success, expired-link states |
| Reset password | Request form, email-sent state, new-password form, done |
| My bookings | List: reference, service, date, status, last update |
| Booking detail | **Status timeline** (received → in progress → quoted → booked → completed), booking details, **message thread**, **quote card** (amount in GHS, details, PDF, accept/decline, expiry), **reference files** upload list, **leave a review** form once completed |
| Account settings | Profile, change password, delete account (with a clear warning and confirmation) |

### C. CMS dashboard (`/dashboard`)

| Screen | Contents |
|---|---|
| Login | Email, password, error state; calm and branded (the brief asks for the client's look, not a default admin) |
| Overview (landing) | Counts (drafts, in review, published, new enquiries, images missing alt text), items awaiting review, recent enquiries, recent activity, top insight cards |
| Content lists | Services, projects, pages, posts, clients, testimonials, videos: status chip, updated by/when, demo flag, search, filters, drag to reorder where relevant |
| **Content editor** | Fields per type, **block editor** for the body (§11), image/video pickers, SEO panel (title ≤ 70, description ≤ 160, share image, with a live search/social preview), **workflow bar** that changes by role and status (Save draft · Preview · Submit for review · Publish · Unpublish · Reject with note), go-live checklist when required fields are missing, per-item analytics panel |
| **Media library** | Grid and list, upload with progress (drag and drop), metadata panel (title, alt text, decorative toggle, caption, credit, licence, collection, tags), **focal-point picker** with previews of how crops look at phone/desktop ratios, "where it's used" list, "missing alt text" filter, delete blocked when in use |
| Homepage editor | Hero, headings, featured items order |
| Menu editor | Main and footer menus as a drag-and-drop tree (one level of nesting); link to a page or a custom URL |
| Site settings | Logos, favicon, contact, social links, default SEO, booking intro, notification emails |
| **Enquiries inbox** | List with status, type (booking/contact), service, budget, customer or guest, date; filters and search; detail with customer data (read-only), status, assignee, internal notes (visibly private), **message thread with reply box**, **quote composer**, export (CSV/Excel) |
| Customers | List of customer accounts with their bookings |
| Review queue | Customer-submitted testimonials awaiting approval |
| Users and roles | List, invite/create, change role, deactivate (with guards) |
| Activity log | Who did what, when |
| **Analytics** | See §14 |

## 8. Key journeys to prototype

1. **Visitor → booking:** land on home → watch the showreel → open a case study → filter the portfolio by service → Book a Project → success with reference
2. **Customer follow-up:** create an account after booking → verify → my bookings → read a message and reply → accept a quote → leave a review after completion
3. **The live CMS demo (judged):** Editor logs in → edits a draft project → uploads an image with alt text and sets the focal point → Preview → Submit for review → Publisher publishes → the public site shows it → unpublish → gone
4. **Enquiry handling:** new enquiry on the overview → open it → assign, add a note, message the customer, send a quote → export to Excel
5. **Decision-making:** analytics overview → insight card "booking form abandoned at budget field" → open the funnel → see the drop-off

## 9. Components (with every variant and state)

Buttons (primary, secondary, ghost, destructive, icon; default/hover/focus/active/disabled/loading) · links and the skip link · navigation (desktop, phone menu open/closed, dark/light tone) · cards (project, service, post, client, testimonial; with and without image, demo label, featured) · filter chips and tabs · pagination · form controls (text, email, phone, date picker, select, textarea with counter, checkbox, radio, file upload, search; with label, hint, error, success, disabled) · status chips and the booking timeline · message bubbles (customer, staff, internal note) · quote card · toasts and inline alerts · modals and confirm dialogs · empty states · skeletons with image placeholders · video player (poster, play, loading) · gallery/lightbox · data table (sortable, selectable, with bulk actions) · block editor blocks · media picker · focal-point picker · charts and KPI tiles (§14) · date-range picker with compare · breadcrumbs · avatars and role badges

## 10. States every screen needs

- **Loading:** skeletons; images fade in from a blurred placeholder the backend provides
- **Empty:** first-use guidance in the dashboard ("No projects yet: add your first case study"), and graceful public sections that hide themselves if empty
- **Error:** server messages are written for humans and shown as-is, e.g. *"Preferred date can't be in the past."*, *"Enter a Ghana phone number like 0241234567 or +233241234567."* Design inline field errors and a form-level summary
- **Rate limited:** *"Too many submissions. Please try again in a few minutes."*
- **Success:** booking reference, saved/published confirmations
- **Permission:** controls a role can't use are hidden or disabled, with an explanation where helpful (*"Only a Publisher can publish."*)
- **Content extremes:** long titles, missing images, a single item, 50 items, very long quotes, no social links

## 11. Flexible content blocks

Pages, services, projects and posts are built from blocks that editors stack in any order. Design each as a public component and as a dashboard editor block:

| Block | Content |
|---|---|
| Heading | Text, level 2–4 |
| Rich text | Paragraphs, links, lists, bold/italic |
| Image | Image + caption |
| Gallery | Several images |
| Video | YouTube, Vimeo or file, with poster |
| Quote | Text + attribution |
| Credits | List of role + name |

New block types may be added later, and the site simply skips types it doesn't know. Show how blocks look in sequence on a case study, so they read as a story rather than a stack of boxes.

## 12. Images and video

- **Real Bezaleel work only, or licensed media.** No irrelevant stock imagery (that's penalised). We still need to confirm which real photos, footage and logo we may use.
- Every image arrives in five widths (480, 800, 1200, 1600, 2400px) as WebP with its width/height, a **blur placeholder** and an optional **focal point**. Tell us the **aspect ratio of every image slot** at each breakpoint (hero, cards, gallery, logos, avatars), so the focal point can crop well.
- **Alt text is mandatory** for every non-decorative image. Design the alt-text field as prominent, with guidance.
- **Video:** show a poster until someone presses play; no autoplay with sound. If the hero uses a silent looping clip, design the poster fallback and a pause control.

## 13. Motion

- **Purposeful only:** guide attention, show state changes, add a cinematic feel at a few signature moments (the hero, the case study opening, the gallery). Skip effects that are just decoration.
- Specify durations (e.g. fast / base / slow) and which easing applies where.
- **Every animation needs a reduced-motion version.** The site respects the operating system setting, and our tests run with motion reduced.
- Motion must never delay reading or interaction, or hurt loading speed.

## 14. Analytics and insights screens

The dashboard turns every visit, impression, click and engagement into information for decisions. Design for **non-technical staff**: plain language, a clear "so what", no wall of charts.

| View | Content |
|---|---|
| Overview | KPI tiles (visitors, sessions, page views, engaged time, bounce rate, enquiries, visit-to-enquiry conversion) with change vs the previous period; trend chart; "on site now"; top insight cards |
| Acquisition | Sources, social platforms and campaigns, comparing visitors **vs enquiries and bookings**; device and country breakdowns |
| Content performance | Table and charts per project/service/post/reel: views, impressions → click-through, engaged time, scroll depth, video completion; a "content that converts" highlight |
| Booking funnel | View → start → each field → submit, with drop-off at each step and the fields causing errors |
| Engagement | Button click rates, filter usage, WhatsApp/phone/email clicks, gallery and video engagement |
| Enquiries and revenue | By service, budget, location, lead time; pipeline (new → quoted → booked); staff response time; accepted quote value in GHS |
| Customers | Sign-ups, repeat customers, reviews |
| **Insight cards** | Plain-English finding + suggested action + severity, e.g. *"58% of booking forms are abandoned at the budget field"* → "Review the budget bands". Design them as the hero of the analytics area |
| Per-item stats | A compact panel inside each content editor |

Controls: date range with presets, compare to the previous period, filters (source, device, country, content), CSV export. Formatting: numbers with thousands separators, money as **GH₵**, dates in Africa/Accra time. **Charts need accessible alternatives:** a short text summary and a data table toggle, and colour is never the only signal.

**Please name interactive elements consistently** (e.g. `cta.book.hero`, `card.project`, `filter.service`) in your layer names. The frontend uses the same names to track clicks and impressions, so the analytics reads naturally.

## 15. Responsiveness

- Design at **390 (phone), 820 (tablet), 1440 (laptop) and 2560 (large screen)**. Show how layouts flow in between.
- Large screens are judged too. Don't just centre a narrow column at 2560: use the space for cinematic imagery while keeping line lengths readable.
- Touch targets at least **44 × 44px** on phone and tablet.
- **Nothing may overflow sideways at any width.** Our tests fail the build if it does.
- Navigation: a full menu on large screens, an accessible menu button on small screens (open/close, focus trap, closes with Escape).

## 16. Accessibility (WCAG 2.1 AA, tested automatically on every page)

- Contrast: **4.5:1** for body text, **3:1** for large text and UI components, in both light and dark sections, including text over images and video (add scrims)
- A visible **focus style** on every interactive element; a skip link to the main content
- Colour is never the only signal (status chips have text; charts have labels and patterns)
- Form fields have visible labels; errors are tied to fields in words
- Headings in logical order; one h1 per page
- Readable line lengths and sizes; text resizable to 200% without breaking

## 17. Performance

The brief asks for "loading speed" alongside immersion. Keep the hero light: a poster image first, video on demand. Limit font families and weights (each one is a download), avoid effects that need heavy scripts, and prefer CSS motion. Blur placeholders and fixed aspect ratios prevent layout jumps.

## 18. What you get from us

- The live interim site and the mock API data (`web/mock-api/fixtures/`), showing real data shapes
- The exact fields and limits per screen (this document; detail in `.claude/skills/bezaleel-api/references/`)
- `README.md`: features, users, roles, analytics
- `plan/BACKEND_BUILD_PLAN.md` and `plan/FRONTEND_ALIGNMENT.md`: what gets built when
- Answers to questions, quickly

## 19. Priority order (so the most-judged screens land first)

The deadline isn't confirmed yet. Deliver in this order, so the frontend can build while you continue:

| Tier | Screens | Why |
|---|---|---|
| **1** | Tokens + type scale, header/footer, Home, Portfolio, Case study, Book a Project (+ success), the components they use, at all four widths | Most visible to judges; sets the whole visual language |
| **2** | Dashboard login, overview, content list + editor with workflow bar, media library with focal point, enquiries inbox | The live CMS demo (25 marks) |
| **3** | Services + detail, Showreel, Clients, About, Contact, 404, preview banner, demo label | Completes the public site |
| **4** | Analytics views and insight cards, homepage and menu editors, settings | Decision-making and admin depth |
| **5** | Customer portal, Journal + post, users, activity log, review queue, customers | Remaining flows |

## 20. Open questions for you

1. Do you keep any of the interim direction (dark hero, lime accent, Manrope / Plex Mono / Cormorant), or start fresh?
2. What's Bezaleel's existing brand (colours, typefaces, logo usage rules)? Do they have brand guidelines?
3. Which real photos and footage can we use, and can you art-direct their selection?
4. Will you supply the logo as SVG with light and dark versions?
5. Your delivery dates for tiers 1–5, once the deadline is confirmed.

## 21. Done checklist (for each handoff)

- [ ] Tokens defined as Figma variables, mapped to the names in §6
- [ ] Every screen in the tier at 390 / 820 / 1440 / 2560
- [ ] Loading, empty, error, success and role states included
- [ ] Contrast checked for every text/background pair, including over imagery
- [ ] Focus states and reduced-motion versions shown
- [ ] Image aspect ratios and focal-point behaviour annotated
- [ ] Interactive elements named for tracking
- [ ] Real copy, no lorem ipsum
- [ ] Fonts and assets licensed and listed
