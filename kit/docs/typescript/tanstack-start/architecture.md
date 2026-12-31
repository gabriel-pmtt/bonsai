# TanStack Start Architecture

TanStack Start & TanStack Router conventions on top of [react/architecture.md](../react/architecture.md) and [node/architecture.md](../node/architecture.md). Works for both single-app repos (`src/`) and monorepos (`apps/web/src/`).

## 1. Route Folders & `getRouteApi`

Every route file lives inside its own folder, never flat beside siblings:

```text
# ✅
src/app/
├── sign-in/
│   └── index.tsx            # /sign-in
└── projects/$slug/
    ├── route.tsx            # layout + loader shared by child pages
    ├── (overview)/          # route group (adds no URL segment) → /projects/$slug
    │   └── index.tsx
    ├── tasks/               # /projects/$slug/tasks
    │   └── index.tsx
    └── _private/            # route-only plumbing (e.g. route-api.ts; pathless in TanStack Router)
        └── route-api.ts

# ❌
src/app/sign-in.tsx
src/app/sign-in/_private/
```

- **No `index.ts` barrels under `src/app/`:** import concrete modules.
- **Layout with sibling pages:** move the index page into a parenthesized route group (`(index)/` or a clearer domain name like `(overview)/`). A redirect-only index folds into the layout's `beforeLoad`.
- **Dotted folders** are fine for flat param routes (`orders.$orderId/index.tsx` → `/orders/$orderId`).
- **Never import `Route` from `index.tsx` outside the route module** (causes circular imports). Share `getRouteApi` between sibling/child routes under `src/app/` via `_private/route-api.ts`; inside `src/features/`, call `getRouteApi("/projects/$slug/")` from `@tanstack/react-router` directly (never import from `src/app/`):

```ts
// ✅ shared by child routes under src/app/projects/$slug/
export const projectRouteApi = getRouteApi("/projects/$slug/");

// ✅ inside src/features/ (no import from src/app/)
const routeApi = getRouteApi("/projects/$slug/");

// ❌ importing Route from a route module (circular + breaks layer boundaries)
import { Route } from "../index";
```

## 2. Pages, Navigation & URL State

- **Thin route modules:** `index.tsx` / `route.tsx` define `Route`, own `beforeLoad` / `loader` / `validateSearch` and route-level not-found/error gates, and compose top-level feature blocks directly ([react/architecture.md](../react/architecture.md)). Single-component routes with no extra layout pass the component straight to `component:`.
- **Links over imperative navigation:** use `<Link>` or `linkOptions({ to, params })`, never a `<button>` that calls `navigate`.
- **Shareable UI state lives in the URL:** active tabs, filters, sorting, and pagination belong in Zod-validated `validateSearch` params, not `useState`. The writer of a search param owns its setter; siblings read it via `getRouteApi`.

## 3. SSR & Data Loading

- **Prefetch in route loaders:** for data needed on initial render, prefetch via the router context's `queryClient` inside `loader` instead of fetching inside `useEffect` (`ensureQueryData` for standard queries) — avoids client waterfalls and SSR flicker.
- **Keep `beforeLoad` fast and narrow:** use it for auth/redirect guards and shared route context, not heavy page queries.

<!-- @include ./_blocks/bonsai-react-query.md when pkg:@bonsai-dev/react-query -->

## 4. Server Boundary (`createServerFn` & API Routes)

- **`createServerFn` is the default for web server work:** SSR loaders, form mutations, and web-only actions validate input with Zod (`inputValidator`) and delegate to a single use-case in `use-cases/` ([node/architecture.md](../node/architecture.md)) — no SQL or domain logic inline.
- **API routes (`src/app/api/`)** are for external HTTP contracts only: webhooks, multipart uploads, and third-party HTTP handlers. Put route-local helpers in a pathless `_private/` folder next to the handler.
- **Server-only modules never enter the client graph:** keep DB clients, secrets, and Node-only SDKs under `src/server/` (or a server-only workspace entrypoint) so they are never bundled into the browser.
- **Monorepo SSR bundling:** Vite externalizes dependencies declared on the web app's own `package.json`; if a workspace package pulls in Node-only packages needed at SSR/prerender time, declare them on the web app too so Vite does not bundle them into the SSR output.

<!-- @include ./_blocks/trpc.md when docs/typescript/node/trpc.md -->
