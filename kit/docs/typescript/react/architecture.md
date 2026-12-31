# React Architecture (3-Layer Feature-Based, adapted from Bulletproof React)

How React code is layered, colocated, named, and composed across web and mobile apps. Based on the **Bulletproof React** 3-layer model with two deliberate adaptations: inside each feature, **root = public API + `_private/`** (with `PascalCase/` component units and `kebab-case/` grouping folders as needed) replaces fixed `components/`/`hooks/`/`api/` subfolders, and page composition stays strictly in Layer 1 (no pass-through `*Page`/`*Screen` wrappers inside `features/`). Component, hook, styling, and form patterns live in [conventions.md](conventions.md); deterministic size, count, and import limits live in `@bonsai-dev/eslint`.

**At a glance**

```text
Layer 1: screens/ (mobile) · app/ (web)      thin routes & screens; read URL params & compose features
                 │  imports @/features/<domain> (root index.ts only)
                 ▼
Layer 2: features/<domain>/                  100% of domain code (auth, users, orders, projects, billing)
                 │  each has index.ts as its sole front door; never imports another feature or screens/app
                 ▼
Layer 3: components/ · lib/ · providers/     domain-free shared base (web: client/ · lib/)
                                             never imports features/, screens/, or app/
```

---

## 1. Three-Layer Architecture `[ESLint]`

- **All domain code lives in `src/features/<domain>/`** — even when only one screen uses it today. Deleting a feature folder should remove that entire domain's UI, forms, sheets, and hooks.
- **Screens are the page orchestrators (no middleman `*Page`/`*Screen` wrappers `[ESLint]`):** `screens/` (mobile) and `app/` (web) read route params/search, set navigation chrome, and compose the page's top-level domain blocks directly (combining multiple domains directly when needed — features never import each other). Never wrap a multi-block page inside a pass-through `*Page` / `*Screen` / `*Detail` / `*Directory` component in `features/`; only a single-form screen (`SignInForm`, `ItemForm`) renders one feature component.
- **State stays inside its feature:** components inside a feature own their own TanStack Query hooks and state — no prop-drilling query fields from screens or across domain blocks (see [State Ownership & Client Boundaries](#3-state-ownership--client-boundaries)).
- **Feature front door `[ESLint]`:** `features/<domain>/index.ts` is the only file Layer 1 may import, and it never exports from `./_private/**`. Inside a feature, import concrete sibling files directly (never the feature's own `index.ts`). `PascalCase/` component folders (in `features/` or `components/`) use their own `index.ts` as their front door — never deep-import their internals or nest `_private/` inside them.
- **Global `components/`** holds only domain-free primitives (`Avatar`, `ThemeGrid`, `Buttons`, `Inputs`, …).

## 2. Colocation & Naming Inside a Feature

Inside `src/features/<domain>/`, the **root** holds public modules (exported by `index.ts`) and **`_private/`** (feature root only `[ESLint]`) holds everything internal (never exported by `index.ts` `[ESLint]`).

Two folder kinds work anywhere inside a feature (and in `components/`):

- **`PascalCase/` (component unit, has `index.ts`):** a single component together with its exclusive support files (`OrderList/index.ts`, `OrderList.tsx`, `OrderRow.tsx`). Outside callers import the folder (`./OrderList`), never its internals `[ESLint]`; siblings inside import each other directly (`./OrderRow`, never `./index`). Never nest `_private/` inside a component folder `[ESLint]` — its `index.ts` is already the boundary.
- **`kebab-case/` (grouping folder, no barrel):** groups related sibling files — components, hooks, or mixed — wherever helpful (including at the feature root, inside `_private/`, or inside a `PascalCase/` folder). At the feature root, re-export its public modules through the feature's `index.ts`.

File/function size and directory file-count limits are enforced by `@bonsai-dev/eslint`: start flat with private helpers below the export, promote to a `PascalCase/` folder when a component needs exclusive support files, and group sibling families into `kebab-case/` folders when a directory grows.

```text
features/orders/
├── index.ts                     # public front door for screens/ and app/
├── OrderCover.tsx               # public, no support files → flat file
├── use-item-href.ts             # public hook → flat file
├── items/                       # public group → kebab-case folder (no barrel; re-exported by index.ts)
│   ├── ItemCard.tsx
│   └── ItemBadge.tsx
├── OrderList/                   # public component unit → PascalCase folder
│   ├── index.ts                 # front door for OrderList (exports component + public hooks/types)
│   ├── OrderList.tsx
│   ├── SummaryRow.tsx
│   └── OrderRow.tsx
└── _private/                    # everything internal to this feature (never exported by index.ts)
    ├── ItemMissing.tsx          # standalone internal piece → flat file
    ├── OrderStatus.tsx
    ├── filters/                 # internal group → kebab-case folder (no barrel)
    │   ├── filters.ts
    │   └── FilterOptions.tsx
    └── OrderSheet/              # complex internal component unit → PascalCase folder
        ├── index.ts
        ├── OrderSheet.tsx
        ├── CompletedFace.tsx
        ├── SaveOrderFace/       # nested component unit with its own exclusive files
        │   ├── index.ts
        │   ├── SaveOrderFace.tsx
        │   └── PriceBreakdown.tsx
        └── use-undo.ts
```

- **1 reader →** same file, or inside that reader's `PascalCase/` folder.
- **2+ readers in the same feature (or a complex internal component) →** `_private/`.
- **Used directly by a screen/route →** feature root (flat, `kebab-case/` group, or `PascalCase/` folder), exported from `index.ts`.

| File | Name |
| --- | --- |
| Exports a component or context provider | **PascalCase** (`OrderCard.tsx`, `FiltersContext.tsx`) |
| Non-component module | **kebab-case** (`use-undo.ts`, `order-schema.ts`, `order-styles.ts`) |
| Context provider | Single file with context, type, provider, and private hooks |

## 3. State Ownership & Client Boundaries

Business rules and derived state stay on the server; components own locale/timezone formatting (`Intl`), fixed UI copy, enum icon/label tables, and simple templates (`` `${n} items` ``). Form inputs and live previews are the exception.

| Concern | Lives in |
| --- | --- |
| Entity core & screen gates | One shared query with loading/error/empty/access gates in one parent; domain blocks & sheets read via a feature hook (`useOrder(publicId)`), never prop-drilled or mirrored in React Context |
| Independent sections & on-demand panels (sub-resources, lists, comments, galleries, reviews, related items, profile tabs, cross-domain widgets, sheet faces, option lists) | That component's own query/endpoint — for isolated cache invalidation, progressive loading, and autonomous composition |
| URL state | Each child that reads it (`useLocalSearchParams` / `routeApi`); writer owns setter |
| UI state shared by siblings (filters, active tab, selection) | React Context around the subtree — never for mirroring server state |

### Shared Server State (Query-Hook Pattern)

Split queries along **resource boundaries**, not individual columns of the same row:

- **Independent sections & on-demand panels keep their own queries:** sub-resources, lists, comments, photo galleries, reviews, related items, profile tabs, cross-domain widgets, sheet faces, and option lists each own their own query/endpoint inside their component for isolated cache invalidation, progressive loading, and autonomous composition.
- **Entity core stays in one shared query:** keep fields from the primary entity row plus the screen's access/lifecycle gate in **one** query — avoid splitting columns of the same primary entity row into multiple HTTP requests (which causes extra round-trips, duplicated access checks, and layout shift).
- **Encapsulate in a feature query hook:** when multiple domain blocks and sheets on a detail screen (header, summary, timeline, action sheets) consume that shared entity query, wrap it in a feature-level hook (e.g. `useOrder(publicId)` or a narrowed selector hook like `useFullOrder(publicId)` using TanStack Query's `select`) and call it directly inside each consumer. Do not prop-drill query fields down multiple levels, and do not copy server state into a custom React Context — TanStack Query already acts as the provider/cache and deduplicates requests by query key.
- **Gate once in the parent:** keep loading/error/empty/access gates in **one** parent component. Child domain blocks mounted past that gate read from the same hook and use a simple null guard (`if (!order) return null`) rather than duplicating skeletons or error states.
- **Keep props where they belong:** pass data via props to (1) pure/reusable visual components used across multiple contexts or payloads (a shared header, ticket, or live form preview), and (2) list item rows/cards (`items.map`).

```tsx
// ❌ prop-drilling query fields or mirroring server state in a custom Context
<OrderDetailProvider order={order}>
  <OrderSummary status={order.status} total={order.total} customer={order.customer} … />
  <OrderTimeline events={order.events} />
  <CancelOrderSheet orderId={order.publicId} status={order.status} />
</OrderDetailProvider>

// ✅ gate once in the parent; domain blocks & sheets read via a shared feature query hook
function OrderDetailBody({ publicId }: { publicId: string }) {
  const { data: order, isPending, error } = useOrder(publicId);
  if (isPending) return <OrderSkeleton />;
  if (error) return <Placeholder title="Couldn't load order" … />;
  if (!order) return <Placeholder title="Order not found" … />;

  return (
    <>
      <OrderSummary publicId={publicId} />
      <OrderTimeline publicId={publicId} />
      <CancelOrderSheet publicId={publicId} />
    </>
  );
}

function CancelOrderSheet({ publicId }: { publicId: string }) {
  const { data: order } = useOrder(publicId);
  if (!order) return null;
  // renders sheet directly from cached query state
}
```
