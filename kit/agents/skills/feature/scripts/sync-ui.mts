// Creates a feature's ui.html from ui.template.html (when missing) and syncs the app's real
// theme tokens and icon paths into it.
// Usage: node .agents/skills/feature/scripts/sync-ui.mts [--theme <path>] [--icons <path>] <ui.html> [more ui.html…]
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = process.cwd();
const { files, themePath, iconsPath, themeExplicit, iconsExplicit } = parseArgs(process.argv.slice(2));

if (files.length === 0) {
  throw new Error("Usage: node sync-ui.mts [--theme <path>] [--icons <path>] <ui.html> [more ui.html…]");
}

const templateHtml = readFileSync(resolve(scriptDir, "..", "assets", "ui.template.html"), "utf8");
const resolvedTheme = resolve(root, themePath);
const resolvedIcons = resolve(root, iconsPath);

if (themeExplicit && !existsSync(resolvedTheme)) {
  throw new Error(`Theme file not found: ${themePath}`);
}
if (iconsExplicit && !existsSync(resolvedIcons)) {
  throw new Error(`Icons file not found: ${iconsPath}`);
}

const themeBlock = existsSync(resolvedTheme)
  ? extractThemeBlock(readFileSync(resolvedTheme, "utf8"), themePath)
  : null;
const icons = existsSync(resolvedIcons) ? await loadIcons(resolvedIcons, iconsPath) : null;

for (const file of files) {
  const isNew = !existsSync(file);
  if (isNew) mkdirSync(dirname(file), { recursive: true });

  let html = isNew ? templateHtml : readFileSync(file, "utf8");

  if (themeBlock !== null) {
    html = replaceBetween(
      html,
      "<!-- sync:theme -->",
      "<!-- /sync:theme -->",
      `\n<style type="text/tailwindcss">\n${themeBlock}\n</style>\n`,
    );
  }
  if (icons !== null) {
    html = replaceBetween(
      html,
      "/* sync:icons */",
      "/* /sync:icons */",
      `\nconst ICONS = ${JSON.stringify(icons)};\n`,
    );
  }
  writeFileSync(file, html);
  console.log(`${isNew ? "created + synced" : "synced"} ${file}`);
}

function parseArgs(argv: string[]) {
  let themePath = "packages/ui/theme.css";
  let iconsPath = "packages/ui/src/icons.ts";
  let themeExplicit = false;
  let iconsExplicit = false;
  const targets: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg) continue;
    if (arg === "--theme") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) throw new Error("Missing value for --theme");
      themePath = next;
      themeExplicit = true;
      i += 1;
    } else if (arg.startsWith("--theme=")) {
      const value = arg.slice("--theme=".length);
      if (!value) throw new Error("Missing value for --theme");
      themePath = value;
      themeExplicit = true;
    } else if (arg === "--icons") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) throw new Error("Missing value for --icons");
      iconsPath = next;
      iconsExplicit = true;
      i += 1;
    } else if (arg.startsWith("--icons=")) {
      const value = arg.slice("--icons=".length);
      if (!value) throw new Error("Missing value for --icons");
      iconsPath = value;
      iconsExplicit = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      targets.push(arg);
    }
  }

  return { themePath, iconsPath, themeExplicit, iconsExplicit, files: targets };
}

// Only the light @theme block: spec mockups are reviewed in light mode.
function extractThemeBlock(rawCss: string, sourcePath: string) {
  const css = rawCss.replaceAll("\r\n", "\n");
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, " "));
  const match = /@theme(?:\s+(?:inline|static))?\s*\{/.exec(withoutComments);
  if (!match) throw new Error(`Could not find "@theme {" block in ${sourcePath}`);

  const openBrace = match.index + match[0].length - 1;
  let depth = 0;

  for (let i = openBrace; i < withoutComments.length; i += 1) {
    const ch = withoutComments[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(match.index, i + 1);
    }
  }

  throw new Error(`Could not find closing "}" for "@theme {" in ${sourcePath}`);
}

async function loadIcons(resolvedIconsPath: string, displayPath: string) {
  const mod = (await import(pathToFileURL(resolvedIconsPath).href)) as { ICONS?: unknown };
  if (!mod.ICONS || typeof mod.ICONS !== "object" || Array.isArray(mod.ICONS)) {
    throw new Error(`Expected exported "ICONS" object in ${displayPath}`);
  }

  return mod.ICONS as Record<string, string>;
}

function replaceBetween(text: string, open: string, close: string, body: string) {
  const from = text.indexOf(open);
  const to = text.indexOf(close, from === -1 ? 0 : from + open.length);

  if (from === -1 || to === -1) throw new Error(`markers ${open} … ${close} not found`);

  return text.slice(0, from + open.length) + body + text.slice(to);
}
