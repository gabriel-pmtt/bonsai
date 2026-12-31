# React Components, Styling & Forms (web and mobile)

How React components, hooks, styling, and forms are written on top of [architecture.md](architecture.md).

**At a glance**

```text
Screen / feature root     shared control state, static toolbar, ONE layout wrapper (composes extracted chrome)
└─ XChrome ({ children }) optional stateful wrapper/chrome (scroll header, status bar, overlay)
   └─ XBody               useQuery + early-return gates (pending → error → empty → success)
      └─ branch helpers   inner content only: skeleton, list, message
```

---

## 1. Sibling Regions & Stateful Wrappers

When a component mounts two or more UI regions (card, toolbar, list, form, sheet) and one owns state the others don't read (`useState`, query, mutation, form), **extract that region into its own component** — even with one consumer. Loading/empty/filled branches of the **same** region stay together.

The same applies to **stateful wrappers and chrome** (scroll-aware headers, status bars, focus/inset/theme overlays) whose state the inner content doesn't read: **extract the wrapper into a local/dedicated component accepting `children`**. The parent only holds state genuinely shared across siblings, keeping inner children decoupled from wrapper state changes.

```tsx
// ❌ screen owns the account form while also rendering masthead + theme row
function ProfileScreen() {
  const form = useForm({ … });
  const save = useMutation(…);
  return (
    <Screen>
      <ProfileMasthead … />
      <ThemeRow />
      <TextField … />
      <ButtonClick onPress={…}>Save</ButtonClick>
    </Screen>
  );
}

// ✅ each stateful region owns its state; parent only composes
function ProfileScreen() {
  return (
    <Screen>
      <ProfileMasthead … />
      <ThemeRow />
      <AccountSheet />
    </Screen>
  );
}
```

```tsx
// ❌ screen owns scroll/chrome state that gallery & details never read
function ItemScreen() {
  const [pastCover, setPastCover] = useState(false);
  return (
    <Screen>
      <StatusBar style={pastCover ? "dark" : "light"} />
      <ScrollView onScroll={(e) => setPastCover(e.nativeEvent.contentOffset.y > 200)}>
        <ItemGallery />
        <ItemDetails />
      </ScrollView>
    </Screen>
  );
}

// ✅ chrome owns scroll state and wraps children; parent only composes
function ItemScreen() {
  return (
    <ItemScrollChrome>
      <ItemGallery />
      <ItemDetails />
    </ItemScrollChrome>
  );
}
```

## 2. Isolated Async Body

Isolate `useQuery` + its loading/error/empty/success branches in a dedicated subcomponent (`ItemFormBody`, `OrderList`) whenever toolbar/chrome/controls are siblings, so the parent keeps **one** layout wrapper around the async body instead of duplicating it across branches.

**Gate with early returns, not JSX ternary ladders:** pending → error → empty → success (unindented last). Don't write a `resolve*State` helper just to feed a JSX ternary ladder.

```tsx
// ✅ one layout wrapper in parent; async body gates with early returns
function Projects() {
  const [filters, setFilters] = useState(…);
  return (
    <Screen>
      <ProjectFilters value={filters} onChange={setFilters} />
      <View className="gap-3">
        <ProjectListBody filters={filters} />
      </View>
    </Screen>
  );
}

function ProjectListBody(props: { filters: Filters }) {
  const query = useQuery(projectsQueryOptions(props.filters));

  if (query.isPending) return <SkeletonCards />;
  if (query.error) return <Placeholder title="Couldn't load" … />;
  if (query.data.length === 0) return <Placeholder title="No projects yet" … />;

  return query.data.map((p) => <ProjectCard key={p.publicId} … />);
}
```

A single standalone card/panel with no sibling toolbar can gate inline in one component. When multiple child domain blocks or sheets consume the same gated query, read it directly via a shared feature query hook instead of prop-drilling fields or mirroring it in React Context (see [Shared Server State](architecture.md#shared-server-state-query-hook-pattern)).

## 3. Primitives & Wrappers

- **Use the app's kit primitives `[ESLint]`**, never raw `<button>`, `<input>`, `<select>`. A custom pressable piece (card, row) may use raw `Pressable` with a role and accessible label. Missing primitives go in the kit, not inline in a feature.
- **No redundant single-child wrappers:** pass `className`/`style` directly to the child instead of wrapping it in a single-child `div`/`View` — only flag when the child accepts `className`/`style` and the wrapper adds no layout, overflow, `ref`, `key`, or animation prop of its own.
- **Polymorphic surface:** when identical children render as `<button>`, `<Link>`, or `<div>`, pick the element via `React.ElementType` + per-branch props instead of duplicating children:

```tsx
const Component: React.ElementType = props.href ? Link : props.onPress ? "button" : "div";
const elProps = props.href ? { href: props.href } : props.onPress ? { type: "button", onClick: props.onPress } : {};
return <Component {...elProps} className="…">{children}</Component>;
```

## 4. Styling & Tokens

- **Semantic tokens only:** use the project's theme tokens/classes instead of hardcoded colors/hex in feature JSX, and name new tokens by **role** (never by color value or screen element).
- **Multi-state variants (`tv()`):** use `tv()` for multi-state classes (a simple binary ternary like `isOpen ? "rotate-180" : ""` can stay inline). Shared kit components group appearance props under `variant?: VariantProps<typeof xVariant>`, plus `className` (root) and optional `classNames` (inner slots).
- **Spacing:** use `gap-*` on sibling containers and keep global kit components free of built-in outer margins.

## 5. Forms

- **Every form uses `react-hook-form` + `zodResolver`** (exception: a standalone filter/search input with no submit).
- **Share the Zod schema** with the server endpoint (`…Schema` from `@app/shared`, camelCase field names; extend into a local `…FormSchema` for UI-only fields).
- **Scope subscriptions:** use `useWatch` / `useFormState({ name })` in the subcomponent that needs that field — no blanket `form.watch()` `[ESLint]`.
- **Decouple shared form fields with `<FormProvider>` + `useFormContext<SharedFields>()`:** access shared fields via form context typed to the shared subset instead of threading a single form's `UseFormReturn` through props.
- **Controller `field.onChange`** is loosely typed; assert at boundaries (`field.onChange as (v: FormInput["style"]) => void`).

<!-- @include ./_blocks/bonsai-react-query.md when pkg:@bonsai-dev/react-query -->
