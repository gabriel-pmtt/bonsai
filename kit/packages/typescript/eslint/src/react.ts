// Shared React ESLint preset (theme tokens over `dark:`, React Hook Form / Compiler guards, and feature export guards).
import type { RulePreset } from "./types";

import { CLASS_STRINGS } from "./_private/selectors";

/** Returns shared React rules composed by both `webRules()` and `expoRules()`. */
export function reactRules() {
  const darkMessage = "No `dark:` classes: semantic theme tokens already switch with the active theme.";
  const featureWrapperMessage =
    "Don't export `*Page` or `*Screen` wrappers from `features/`; compose feature blocks directly in `screens/` (mobile) or `app/` (web).";

  const features: RulePreset = {
    syntax: [
      {
        message: featureWrapperMessage,
        selector: "ExportNamedDeclaration > FunctionDeclaration[id.name=/^[A-Z][A-Za-z0-9]*(Page|Screen)$/]",
      },
      {
        message: featureWrapperMessage,
        selector:
          "ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[id.name=/^[A-Z][A-Za-z0-9]*(Page|Screen)$/]",
      },
    ],
  };

  return {
    /** Apply to `src/features/**` to prevent pass-through `*Page` / `*Screen` wrappers. */
    features,
    syntax: [
      { message: darkMessage, selector: `${CLASS_STRINGS} Literal[value=/(^|\\s)dark:/]` },
      { message: darkMessage, selector: `${CLASS_STRINGS} TemplateElement[value.raw=/(^|\\s)dark:/]` },
      {
        selector: "CallExpression[callee.property.name='watch'][arguments.length=0]",
        message: "No blanket `form.watch()`: use `useWatch({ control, name })` in the subcomponent that reads that field.",
      },
      {
        selector: "MemberExpression[object.name='props'][property.name='ref']",
        message:
          "Pull `ref` out in the component signature (`{ ref, ...props }`) so the React Compiler doesn't treat every `props.*` read as a ref read.",
      },
      {
        selector: "TSPropertySignature[key.name=/[a-z]+ClassName$/]",
        message: "Use a single `classNames` record instead of separate `*ClassName` slot props.",
      },
    ],
  };
}
