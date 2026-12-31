---

## 3. Templates & UI boundary (`src/features/email/`)

Email templates are UI components, so they follow the feature-folder architecture ([react/architecture.md](../react/architecture.md)) under `src/features/email/` — **never** inside `src/server/`.

```text
src/features/email/
├── index.ts                              # public front door exporting templates
├── _private/
│   └── EmailLayout.tsx                   # shared shell, Tailwind config, brand chrome
└── OrderConfirmedEmail/
    ├── OrderConfirmedEmail.tsx           # template + default export + PreviewProps
    └── OrderConfirmedEmail.test.ts       # render + plain-text unit test
```

- **Outlook-safe styling:** build templates with `@react-email/components` and wrap the layout in `<Tailwind config={{ presets: [pixelBasedPreset], ... }}>` (`pixelBasedPreset` from `@react-email/components`) so `rem` units compile to `px` for Outlook.
- **Local preview server:** export `PreviewProps` and a `default` export from every template component, install `react-email` and `@react-email/ui` as `devDependencies`, and add an `email:dev` script (`email dev --dir src/features/email --port 3035`).
- **Render tests:** assert against the rendered HTML and `toPlainText(html)` output — note that Tailwind v4 inlines `rgb(...)` color values (not hex) and `toPlainText` uppercases headings.
