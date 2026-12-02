# WP Media Audit & Sync Tool: Frontend

The web app of the WP Media Audit & Sync Tool. It is a single-page application in Vue 3 with
TypeScript that lets you audit, clean up and sync a WordPress media library: find missing alt
text, see which files are really shown on the site, find duplicates, see everything in the uploads
folder, delete safely, and assign Cloud Storage images to categories.

It talks only to the **backend API** (the `backend` branch). It never calls WordPress directly,
and it stores no credentials: you log in with an account of this tool, and the session lives in
an HttpOnly cookie the browser's JavaScript cannot read.

---

## Contents

1. [Pages](#pages)
2. [Tech stack](#tech-stack)
3. [Quick start](#quick-start)
4. [Scripts](#scripts)
5. [Configuration](#configuration)
6. [Project structure](#project-structure)
7. [How it works](#how-it-works) (including login and access)
8. [Design system and theming](#design-system-and-theming)
9. [Texts and translation (i18n)](#texts-and-translation-i18n)
10. [Accessibility and keyboard use](#accessibility-and-keyboard-use)
11. [Adding a new page](#adding-a-new-page)
12. [Production build and deployment](#production-build-and-deployment)
13. [Troubleshooting](#troubleshooting)

---

## Pages

| Page | Route | What you can do |
| --- | --- | --- |
| **Log in** | `/login` | E-mail and password, "keep me logged in for 30 days", show/hide password. Clear messages for wrong credentials, accounts waiting for approval, disabled accounts and too many attempts. On a fresh installation it offers to create the administrator. |
| **Register** | `/register` | Name, e-mail, password with live rules (length, no outer spaces, both match). The very first account becomes the administrator and is logged in right away; later accounts wait for approval, and the page then confirms the registration. When an administrator has closed registration, the page says so. |
| **Dashboard** | `/` | See library totals, alt-text coverage (images only), files without a parent post, duplicate notice, active plugins and recent activity. Every card links to the filtered list behind it. |
| **Media Audit** | `/media` | Search and filter (alt text, parent post, type, date, **shown on site**, **duplicates**), sort, page through the library, and edit alt text inline. Select one or many files to export (CSV/JSON) or delete. The detail drawer shows where the file is used on the site, its duplicate group, metadata, EXIF, version history, a diff and rollback. `?id=<media id>` opens the drawer directly. |
| **Uploads Folder** | `/uploads` | See **every file in the uploads folder**, not only library items. Totals are split into library files, generated sizes, related copies (WebP/AVIF, unscaled originals, old sizes) and files that are not in the library. Browse folders with breadcrumbs and size bars, see sizes by file type, and use a searchable, sortable file list with links to the file and its library item. CSV export. Refreshed with every Sync. On a site that needs the one-time setup, the page shows the steps and a "Copy code" button. |
| **Plugin Manager** | `/plugins` | Read-only plugin list with status, version, author and wordpress.org link. |
| **Bulk Delete** | `/bulk-delete` | Delete by criterion: likely duplicates, no parent post, no alt text, older than, larger than. A preview, a 3-step confirmation (type `DELETE`) and live progress come with it. Criteria are locked until a site usage scan has run, and they never delete files found on the site. |
| **CSV Category Sync** | `/csv-import` | A wizard: upload → validation (live progress) → review of valid and invalid rows → run → report (CSV/JSON). |
| **Audit Log** | `/logs` | Every action with filters, a detail view with JSON details, and export. |
| **Settings** | `/settings` | WordPress connections (add, test, edit, activate, delete) and global options: WordPress rate limit, auto-sync, snapshot before delete, theme, Category Sync method. Normal users can view, test and activate; only administrators can change. |
| **My account** | `/account` | Your profile (e-mail, role, created, last login), change your name, change your password (logs out your other browsers). |
| **Users** *(admin)* | `/users` | Accounts waiting for approval (approve / reject), all accounts with role (administrator / user), status and last login. Enable or disable, set a new password, delete. Switch new registrations on or off. The sidebar shows the number of pending accounts. |

The connection switcher in the top bar changes the **active connection**. All pages show the
data of that site. The round avatar on the right opens your user menu: name, e-mail, role,
**My account**, **Users** (administrators) and **Log out**.

---

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Vue 3 (`<script setup>`, Composition API) + TypeScript (strict) |
| Build | Vite 5 |
| Styling | Tailwind CSS 3 with the design tokens as CSS variables (light and dark) |
| Server state | TanStack Query (`@tanstack/vue-query`): caching, background refresh, `keepPreviousData` for paging |
| Client state | Pinia (auth, connections, theme, toasts) |
| Routing | Vue Router 4 (HTML5 history, lazy-loaded pages) |
| HTTP | Axios with one error normaliser (`errorMessage`) |
| Texts | vue-i18n (en-GB); all strings in one file |
| Fonts and icons | Inter, JetBrains Mono (`@fontsource`), Material Symbols, all bundled locally, so no external CDN calls |
| Type checking | `vue-tsc` |

No component library is used: the small UI kit (modal, drawer, toast, dropdown, pagination,
progress bar, skeleton, empty state, donut chart) lives in `src/components/ui/`.

---

## Quick start

Requirements: **Node.js 20 or newer** and a running backend on `http://127.0.0.1:8000`
(see the `backend` branch).

```bash
npm install
npm run dev
```

Open **http://localhost:5173**.

The dev server forwards `/api` and `/mockwp` to the backend, so no CORS setup is needed during
development.

**First steps in the app:**

1. **Create the administrator.** On a fresh installation the login page shows "No accounts
   yet → Create administrator". The first account becomes the administrator. Do this before
   anyone else opens the app.
2. **Settings → New connection** (you land there after creating the administrator). Enter the site URL, an administrator user and a WordPress
   application password, or click **"Fill in the local mock site"** when the backend runs with
   the mock. Then **Test → Save**.
3. Click **Sync media** (top bar or Dashboard).
4. Open **Media Audit** and click **Scan site usage**, so you can see which files are shown on the
   site. Bulk Delete stays locked until this has run.
5. Open **Uploads Folder** to see the full folder (one-time setup on the site, shown on the page).
6. Colleagues register on `/register`; approve them on the **Users** page.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload on port 5173 |
| `npm run build` | Type check (`vue-tsc --noEmit`), then production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Type check only |

---

## Configuration

| Variable | Where | Default | Meaning |
| --- | --- | --- | --- |
| `VITE_BACKEND_URL` | environment when running `npm run dev` | `http://127.0.0.1:8000` | Where the dev server forwards `/api` and `/mockwp`. |

In production the app calls `/api/...` on its own host. The web server (see `nginx.conf`)
forwards those calls to the backend, so the built files contain no backend URL.

The backend must allow the frontend's address in `CORS_ORIGINS` when they run on different
hosts or ports without a proxy.

---

## Project structure

```
index.html                 HTML shell
vite.config.ts             Vue plugin, "@" -> src alias, dev proxy to the backend
tailwind.config.js         design tokens (colours, type scale, radii, shadows)
postcss.config.js
nginx.conf                 production web server: static files + /api proxy (SSE-friendly)
Dockerfile                 build with Node 22, serve with nginx 1.27
public/favicon.svg
src/
  main.ts                  creates the app: Pinia, router, i18n, TanStack Query, fonts, icons
  App.vue                  public layout (login/register) or app layout (sidebar, top bar, page outlet,
                           toasts, command palette); reacts to expired sessions
  styles.css               Tailwind layers + component classes (card, btn-*, badge-*, table, input…)
  router/index.ts          routes, NAV / ADMIN_NAV for sidebar and command palette, login guard,
                           safeRedirect (only same-site paths after login)
  api/
    client.ts              typed API client (one function per endpoint), error helpers, export URLs
    types.ts               TypeScript types for every API response
  stores/
    auth.ts                logged-in user, isAdmin, check / login / register / logout
    connections.ts         connections list + active connection
    theme.ts               light / dark / system
    toast.ts               notifications
  composables/
    useJob.ts              follows a background job via SSE, with polling fallback
  lib/
    format.ts              numbers, bytes, dates, relative time, copy to clipboard
    diff.ts                word diff for the revision history
    logs.ts                icons and badge colours for audit-log actions
  i18n/
    index.ts               vue-i18n setup (en-GB)
    en.ts                  every text shown in the UI
  views/                   one file per page
    DashboardView.vue  MediaAuditView.vue  UploadsView.vue  PluginsView.vue
    BulkDeleteView.vue CsvImportView.vue   AuditLogView.vue SettingsView.vue  NotFoundView.vue
    LoginView.vue      RegisterView.vue    AccountView.vue  UsersView.vue
  components/
    auth/                  AuthShell (brand panel + form frame), PasswordInput (show/hide)
    layout/                AppSidebar (+ admin section with pending badge), AppTopbar (connection
                           switcher, theme, user menu), CommandPalette (Ctrl+K)
    media/                 MediaDrawer, AltTextCell, UsageBadge, UsageScanPanel, DuplicateBadge
    settings/              ConnectionModal (test before save)
    csv/                   ReportModal
    ui/                    BaseModal, BaseDrawer, DropdownMenu, PaginationBar, ProgressBar,
                           SkeletonBlock, EmptyState, DonutChart, ToastHost
    BulkDeleteConfirm.vue  3-step delete confirmation with "shown on site" warnings
    JobProgressCard.vue    live progress panel for sync, delete and CSV runs
    PageHeader.vue, NoConnection.vue
```

---

## How it works

### Login and access

- The backend sets an **HttpOnly, SameSite=Strict session cookie** on login. The frontend never
  sees or stores a token. Requests (and the live-progress streams) carry the cookie automatically
  because the app and the API share one origin (Vite proxy in development, nginx in production).
- **Route guard** (`src/router/index.ts`): on the first navigation the app asks
  `GET /api/auth/me`.
  - Not logged in: every page except `/login` and `/register` redirects to `/login?redirect=<page>`.
  - After login you return to that page. Only same-site paths are accepted as a redirect target.
  - Routes with `meta.admin` (Users) send normal users back to the Dashboard.
- **Session ends while you work** (expired, logged out elsewhere, account disabled): the next API
  call answers 401. An Axios interceptor then shows "Your session has ended" and opens the login
  page with a redirect back.
- **Log out** calls the API and reloads the app on `/login`, which clears every cached query of
  the previous user.
- **Admin-only UI:** the Users page and sidebar section, connection create/edit/delete, and the
  Save button of global settings are only shown to administrators. The backend enforces the
  same rules, so hiding is only for clarity.
- The audit log shows a **User** column (who did it). Entries from background jobs show the
  user who started them.

### Data loading

- Every request goes through `src/api/client.ts`. Pages never call Axios directly.
- Reads use **TanStack Query** with keys that include the active connection ID, so switching
  the site loads the right data. For example: `['media', activeId, filters]`,
  `['uploads-files', activeId, filters, sort, page]`.
- After a change (edit, sync, delete), the related queries are invalidated and reload by
  themselves.
- Lists keep the previous page visible while the next page loads (`keepPreviousData`), so
  tables do not flicker.
- Filters live in the URL query where it helps sharing, for example
  `/media?alt_status=without`.

### Background jobs

Sync, site usage scan, uploads folder read, bulk delete and CSV runs are jobs on the backend.
`useJob()` in `src/composables/useJob.ts`:

1. takes the job snapshot that the start endpoint returns,
2. opens a **Server-Sent Events** stream (`/api/jobs/{id}/events`) for live progress,
3. falls back to polling every second if the stream drops,
4. calls your callback once when the job is done, failed or cancelled (to show a toast and
   reload data).

When a page opens while a job is already running (for example a scan started in another tab),
the page picks the running job up from the status endpoint and keeps following it.

### Errors

`errorMessage(err)` turns every backend or network error into one readable sentence. That
includes FastAPI validation lists and the "backend not reachable" case. Errors appear as
toasts or inside the affected card, never as raw JSON.

### Safety in the UI

- Deleting always needs the 3-step confirmation and typing `DELETE`.
- Files found on the live site are marked "On site" everywhere, and are left out of deletes
  unless you explicitly include them.
- Bulk-delete criteria stay locked until a site usage scan exists.
- Alt text is only shown and asked for on images. For PDFs and other documents the cell stays
  empty.
- The Uploads Folder page is read-only.

---

## Design system and theming

- Colours, type scale, radii and shadows come from the project's `DESIGN.md` and are defined
  as **CSS variables** in `src/styles.css`, with a light and a dark set. `tailwind.config.js` maps
  them to Tailwind names (`bg-surface`, `text-ink`, `text-accent`, `bg-danger-soft`,
  `text-headline-lg`, …).
- Reusable component classes are in `src/styles.css`: `card`, `card-pad`, `btn-primary`,
  `btn-secondary`, `btn-sm`, `icon-btn`, `input`, `select`, `checkbox`, `badge-success`,
  `badge-warning`, `badge-danger`, `badge-accent`, `badge-neutral`, `table`, `callout`,
  `code-block`, `eyebrow`, `mono`, `page-title`.
- **Theme:** light, dark or system, switched in the top bar or Settings. The choice is
  remembered in the browser (`localStorage`) and applied before the first paint.
- Icons: `<span class="icon">name</span>` with any Material Symbols name; add `icon-fill` for
  the filled style.

Use the tokens and component classes instead of raw colours, so both themes keep working.

---

## Texts and translation (i18n)

- **Every** visible text is in `src/i18n/en.ts` (English, en-GB spelling), grouped by page:
  `nav`, `dashboard`, `media`, `uploads`, `bulk`, `csv`, `logs`, `settings`, `usage`, `dup`, `job`, …
- Use `t('section.key')` in components, never hard-coded strings.
- Numbers, bytes and dates are formatted with the active locale through `src/lib/format.ts`.
- **Adding a language:**
  1. copy `en.ts` to, for example, `de.ts` and translate the values,
  2. register it in `src/i18n/index.ts`,
  3. set the locale.

  The keys and placeholders (`{count}`) must stay the same.

---

## Accessibility and keyboard use

- **Ctrl+K** (⌘K on Mac) opens the command palette: jump to any page or run common actions.
- Modals and drawers trap focus, close on **Esc**, and return focus to where you were.
- Table rows that open details work with **Enter**.
- Icon-only buttons have `aria-label`s, and progress areas use `aria-live`.
- Every list has loading (skeleton), empty and error states.

---

## Adding a new page

1. Create `src/views/MyView.vue`. Use `PageHeader`, `NoConnection` (when no site is active) and
   the UI kit.
2. Add the route in `src/router/index.ts`, and add it to `NAV` if it belongs in the sidebar and
   command palette (`ADMIN_NAV` and `meta: { admin: true }` for administrator pages). Pages need a
   login automatically; only add `meta: { public: true }` for pages like login.
3. Add the API calls to `src/api/client.ts` and their types to `src/api/types.ts`.
4. Add all texts under a new section in `src/i18n/en.ts`.
5. For long work, start a backend job and follow it with `useJob()`.
6. Run `npm run build`: the type check must pass.

---

## Production build and deployment

```bash
npm ci
npm run build          # output in dist/
```

`dist/` is a static site. Serve it with any web server that:

1. serves `index.html` for unknown paths (the app uses HTML5 history routing),
2. forwards `/api/` to the backend, **without buffering**, so Server-Sent Events stream, and with
   a long read timeout,
3. allows uploads of at least 12 MB (the CSV limit is 10 MB).

`nginx.conf` does exactly this and caches the hashed files in `/assets/` for a year.

**Docker:**

```bash
docker build -t wp-media-audit-frontend .
docker run -d -p 8080:80 wp-media-audit-frontend
```

The nginx config forwards `/api/` to `http://backend:8000`. Run the container in the same Docker
network as a backend container named `backend` (for example with docker compose; an example
`docker-compose.yml` is in the backend README), or change `proxy_pass`.

Serve it over **HTTPS** when it is reachable by others (the session cookie is then marked
`Secure`), create the administrator right after the first start, and turn registration off on the
**Users** page once your team has accounts.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "The backend is not reachable. Is it running on port 8000?" | Start the backend, or set `VITE_BACKEND_URL` before `npm run dev`. |
| Page says "No active connection" | Add or activate a connection in **Settings**. |
| Bulk Delete criteria are locked | Run **Scan site usage** first (Media Audit or Bulk Delete page). |
| Uploads Folder shows the one-time setup | The read-only listing code is not on the site yet: follow the steps on the page, then click **Check and read now**. |
| Progress bar does not move behind a proxy | The proxy buffers `/api/`. Turn buffering off (see `nginx.conf`). |
| Blank page after deploy on a sub-path | Serve the app from the domain root, or set Vite's `base` and the router base. |
| Type errors on `npm run build` | Run `npm run typecheck` and fix them; the build refuses to continue otherwise. |
| Always sent back to the login page | The session cookie is not kept: open the app and the API on the **same origin** (use the dev proxy or nginx), and over HTTPS in production. |
| "Your account is waiting for approval" | An administrator approves it on the **Users** page. |
| "Too many failed logins" | Wait 15 minutes, or ask an administrator to set a new password. |
| Forgot the administrator password | On the server: `python -m app.users_cli reset-password you@example.com` (see the backend README). |
| Users page missing | It is only shown to administrators. |
