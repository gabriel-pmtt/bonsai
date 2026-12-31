# The image prompts

Fill the `<…>` from the request and the project's theme tokens. Write the prompt in English (image models follow it better) and the screen's copy in the project's UI language. Save each filled prompt as a `.txt` in the run dir for `generate.mts`.

Why they're written like this:

- **Never attach today's version of the screen being redesigned.** An image model given a screenshot of the screen it is redesigning repaints the same layout. (An already-approved sibling screen from `work/ui/ui.html` may be attached only as a style-continuity reference for new rounds.)
- **Scale is spelled out.** Without it the type comes out too big and everything crammed: name the exact viewport and body/spacing scale (e.g. mobile `390×844 pt`, body `15–16 pt`, `16–24 pt` spacing; or desktop `1440×900 px`, body `14–16 px`, generous whitespace).
- **At most 4 frames per image.** With 5 or more each frame is small and the type unreadable.
- **A photo is its own image.** When a screen needs a cover photo, draw it alone (a photo prompt, no
  UI, no text) and use the file; a photo cropped from a mockup carries its overlays.

## Concepts (step 2)

```text
Design <N> radically different concepts for <one mobile/web screen | one component, the …>,
side by side in one image, each in its own <iPhone frame (390×844 pt) | desktop browser frame (1440×900 px)>, labelled A, B, C… above the
frames. <Light|Dark> mode. Flat, high-fidelity, straight-on UI, no hands, no perspective. The bar: a
shipped top-tier <mobile | web> product (<3–5 apps that do this kind of screen well>). It must
feel designed and premium, never a template or a wireframe. Drawn at true target scale: <e.g. body 15–16 pt, 16–24 pt between elements, nothing touching>.

THE SCREEN: <what it is, who uses it, the task in one or two sentences, the state drawn>.

REDESIGN (if applicable): <describe current friction and what works in words>.

Requirements: <required tokens, accessibility, fixed chrome, actions and capabilities to preserve>.
For each concept: <a distinct structure and way to complete the task>. Keep actions easy to find,
text legible and repeated data aligned. Use only the supplied content and actions.

Adaptable guidance: <theme palette, typography, spacing, surfaces and emphasis suited to the task>.

Attached: <reference screens from other apps — match their polish and restraint, not their look | approved sibling screen from our app — match its visual style and token restraint, not its layout>.

Content (in the project's UI language, spelled exactly; use only what the concept needs):
- <every title, label, value, button and helper text, as a list>
```
