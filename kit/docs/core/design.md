# Design & UI/UX (web and mobile)

Project-agnostic UI/UX guardrails. Project visual identity (`DESIGN.md`), reference screenshots (`docs/design-refs/`), theme tokens, and copy tone belong to each project; the full UI workflow (`system`, `explore`, `build`, `polish`, `review`) lives in the `ui-design` skill.

## 1. Composition & Visual Hierarchy

Clean comes from **fewer containers, clear type hierarchy, and minimal text**.

- **One primary focus per screen:** keep one clear main action; avoid competing primary CTAs.
- **Avoid nested containers:** prefer open layout separated by space and subtle dividers over stacked cards or boxes inside boxes.
- **Spacing by proximity:** tighten space between related items and widen it between distinct sections instead of applying one uniform gap everywhere.
- **Clear type hierarchy:** primary titles and key metrics should stand out clearly from secondary metadata; use `tabular-nums` on dynamic numbers, counts, and dates.
- **Meaningful color & restraint:** reserve accent color for primary actions and status colors for state (paired with text or an icon, never color alone). Skip decorative gradients, glows, or icon tiles that add no meaning.

## 2. States, Interaction & Accessibility

- **Handle every state:** loading (content-shaped skeleton or progress), empty (what belongs here and how to start), error with recovery/retry, offline, and long or missing text (never clip silently).
- **Clear feedback without duplication:** field-level validation goes inline next to the field; action outcomes use a single notification/toast (avoid showing both visibly for the same event, but don't add extra plumbing just to suppress a default mutation toast that renders behind an open sheet/modal with an inline error). Confirm or offer undo for destructive actions.
- **Explicit apply in overlay filter panels:** when filters live in a secondary layer (bottom sheet, modal, drawer, or popover), keep edits in local draft state and apply them only when the user confirms via the primary apply button — no live result counts on the button and no background refetches on every tap (avoids wasted queries, jarring list shifts behind the overlay, and unexpected side effects before confirmation). Dismissing the overlay discards unapplied edits; clearing filters resets the local draft. Inline single-tap filter chips directly on the main screen may still apply immediately.
- **Consistent refetch feedback on filtered, searched, or sorted lists:** reserve skeletons for the initial load (`isPending`) only — never flash a skeleton back when filters, search, or sort change, even when the previous view was an empty state. While refetching with previous data kept on screen (`isPlaceholderData`), keep the current body (items or empty placeholder) visible and non-interactive with a subtle pulsing opacity animation (falling back to static dimmed opacity under reduced motion), and show the loading spinner inside the filter trigger button (or active control) rather than floating a separate spinner elsewhere (avoids unresponsive-looking slow requests without jarring layout jumps or inconsistent skeleton flashes).
- **Forms & accessibility:** visible labels, appropriate keyboard/autofill attributes, never block paste, accessible labels/roles on custom controls, visible focus states on web, and comfortable touch/click targets. Respect system font scaling and reduced-motion preferences.
