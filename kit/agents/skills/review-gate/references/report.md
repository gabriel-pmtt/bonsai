# Gate report format

In the user's language: one compact header line + a vertical numbered list (never a horizontal table). Every file and doc rule is a markdown link with its line.

When there are **no findings**, emit a single line and skip the list:

````markdown
### 🔍 Gate · <what was checked>
9 files · ✅ all clean
````

Otherwise, two sections, omitting an empty one:

````markdown
### 🔍 Gate · <what was checked>
9 files · ✅ 3 fixed · ❓ 2 to decide

#### ✅ Fixed
**1. ✨ [useOrderForm.ts:34](…#L34)** — `useEffect` synced `selectedItem` into a separate `useState` → derived during render.
**2. 🐛 [OrderSheet.tsx:50](…#L50)** — `OrderSheetStage` kept `dragX` stuck across steps → added `key={step}`.
**3. [OrderForm.tsx:40](…#L40)** — Moved `FIELD_ORDER` above helpers ([conventions.md:103](…#L103)).

#### ❓ To decide
**4. [save-order.ts:20](…#L20)** — Unify `validateTotalOnCreate` and `validateTotalOnEdit` into `validateTotal` (touches 3 files) · **Recommendation:** ✅ yes
```diff
- const res = isEdit ? validateTotalOnEdit(total, prev) : validateTotalOnCreate(total)
+ const res = validateTotal(total, { prev })
```
**5. 🐛 [save-order.ts:83](…#L83)** — Outside the change: ignores re-read error ([architecture.md:56](…#L56)) · **Recommendation:** ✅ fix now
````

- Number items globally (`1`, `2`, `3`, …) so the user can reply with bare numbers (`"4 ok, undo 1"`), and leave dropped findings out.
- **Prefixes:** `🐛` for a bug; `✨` for a simplification no doc asks for, listed first because it deserves the closest look.
- **To decide** items end with a clear recommendation (`✅ yes`, `❌ no`, `📝 update doc`, `🔧 promote to ESLint`); add a short `diff` only when it helps.
