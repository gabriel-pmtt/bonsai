// Gives each chat its own mockup draft folder and moves the owner's pick to the approved screens.
// Usage (from the project root):
//   node .agents/skills/ui-design/scripts/mockups.mts start <screen-slug>
//   node .agents/skills/ui-design/scripts/mockups.mts approve <run-dir> <screen-slug> [image] [--replace]
// `start` prints the new draft folder. `approve` keeps index.html + assets/ (or only [image], a path
// inside the run dir) and deletes the rest of that draft.
import {
  writeFileSync,
  realpathSync,
  readFileSync,
  readdirSync,
  mkdtempSync,
  existsSync,
  renameSync,
  lstatSync,
  mkdirSync,
  statSync,
  cpSync,
  rmSync,
} from "node:fs";
import { basename, relative, resolve, dirname, join, sep } from "node:path";

const USAGE = `Usage:
  node .agents/skills/ui-design/scripts/mockups.mts start <screen-slug>
  node .agents/skills/ui-design/scripts/mockups.mts approve <run-dir> <screen-slug> [image] [--replace]`;

const README = `# UI mockups

Temporary files, managed by the \`ui-design\` skill (its rules win over this summary).

- \`approved/<screen>/\`: only what the owner picked. Read it when building that screen in the app.
- \`drafts/<run-id>/\`: everything one chat makes (screens, assets, scripts, screenshots). Nothing loose outside it.

**Start from zero:** never open, list or imitate another chat's draft or an approved screen unless the owner asks for it. Get your own folder with the skill's \`mockups.mts start <screen-slug>\`.
`;

const ROOT = join(".tmp", "ui-mockups");
const DRAFTS = join(ROOT, "drafts");
const APPROVED = join(ROOT, "approved");

const argv = process.argv.slice(2);
const flags = argv.filter((arg) => arg.startsWith("-"));
const [command, ...params] = argv.filter((arg) => !arg.startsWith("-"));

try {
  if (command === "start" && params.length === 1 && flags.length === 0) {
    start(params[0] ?? "");
  } else if (
    command === "approve" &&
    (params.length === 2 || params.length === 3) &&
    flags.every((flag) => flag === "--replace")
  ) {
    approve(params[0] ?? "", params[1] ?? "", params[2], flags.length > 0);
  } else {
    throw new Error(USAGE);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

function start(slug: string) {
  assertSlug(slug);
  mkdirSync(DRAFTS, { recursive: true });
  mkdirSync(APPROVED, { recursive: true });

  const readme = join(ROOT, "README.md");
  if (!existsSync(readme)) writeFileSync(readme, README);

  console.log(toPosix(mkdtempSync(join(DRAFTS, `${slug}-`))));
  // stderr, so stdout stays exactly the path.
  if (existsSync(join(APPROVED, slug))) console.error(`note: "${slug}" already has an approved screen`);
}

function approve(runDirArg: string, slug: string, image: undefined | string, replace: boolean) {
  assertSlug(slug);
  const runDir = resolveDraft(runDirArg);
  const target = join(APPROVED, slug);
  const hasPrevious = existsSync(target);

  if (hasPrevious && !replace) {
    throw new Error(`${toPosix(target)} already exists; pass --replace only if the owner wants it replaced`);
  }

  const picks = image === undefined ? pickHtml(runDir) : [pickImage(runDir, image)];

  // Copy first: until the final rename succeeds, the draft stays complete and approve can be retried.
  const staged = mkdtempSync(join(runDir, ".approved-"));
  for (const pick of picks) {
    cpSync(pick, join(staged, basename(pick)), { recursive: true, dereference: true });
  }

  mkdirSync(APPROVED, { recursive: true });
  const previous = join(runDir, `${basename(staged)}-previous`);
  if (hasPrevious) renameSync(target, previous);
  try {
    renameSync(staged, target);
  } catch (error) {
    if (hasPrevious) renameSync(previous, target);
    throw error;
  }

  console.log(toPosix(join(target, basename(picks[0] ?? ""))));

  try {
    rmSync(runDir, { force: true, maxRetries: 3, recursive: true });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`warning: approved, but the draft ${toPosix(runDirArg)} could not be fully removed (${reason})`);
  }
  warnLoose();
}

function assertSlug(slug: string) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`screen slug must be kebab-case, like "order-details" (got: ${slug})`);
  }
}

/** Accepts only a real folder directly inside `drafts/`: this path is deleted after approval. */
function resolveDraft(runDirArg: string) {
  const stats = lstatSync(resolve(runDirArg), { throwIfNoEntry: false });
  if (stats?.isDirectory() && existsSync(DRAFTS)) {
    const runDir = realpathSync.native(runDirArg);
    if (dirname(runDir) === realpathSync.native(DRAFTS)) return runDir;
  }
  throw new Error(`run dir must be an existing folder directly inside ${toPosix(DRAFTS)}/ (got: ${runDirArg})`);
}

function pickHtml(runDir: string) {
  const html = join(runDir, "index.html");
  const assets = join(runDir, "assets");
  if (!existsSync(html)) {
    throw new Error("no index.html in the run dir; for an image-only approval, pass the image path");
  }

  const left = findLocalFilesLeftBehind(html, runDir, assets);
  if (left.length > 0) {
    throw new Error(`index.html uses files outside assets/; move them there and fix the paths: ${left.join(", ")}`);
  }
  return existsSync(assets) ? [html, assets] : [html];
}

function pickImage(runDir: string, image: string) {
  // The path may be given from the project root or from the run dir.
  const found = [resolve(image), resolve(runDir, image)].find((path) => existsSync(path));
  const file = found && realpathSync.native(found);
  if (!file || !file.startsWith(runDir + sep) || !statSync(file).isFile() || !/\.(?:png|jpe?g|webp)$/i.test(file)) {
    throw new Error(`image must be a png, jpg or webp file inside the run dir (got: ${image})`);
  }
  return file;
}

/** Finds draft files the page mentions that would be deleted with the draft, breaking the approved page. */
function findLocalFilesLeftBehind(html: string, runDir: string, assets: string) {
  const left = new Set<string>();
  for (const [, path = ""] of readFileSync(html, "utf8").matchAll(/["'`(=\s,]([^"'`()<>=\s,?#]+\.\w+)/g)) {
    const file = resolve(runDir, path.replaceAll("%20", " "));
    if (file === html || !file.startsWith(runDir + sep) || file.startsWith(assets + sep)) continue;
    if (existsSync(file)) left.add(toPosix(relative(runDir, file)));
  }
  return [...left];
}

function warnLoose() {
  const expected = new Set(["README.md", "approved", "drafts"]);
  const loose = readdirSync(ROOT).filter((name) => !expected.has(name));
  if (loose.length === 0) return;
  console.error(`warning: outside approved/ and drafts/ in ${toPosix(ROOT)}/, left untouched: ${loose.join(", ")}`);
}

function toPosix(path: string) {
  return path.replaceAll("\\", "/");
}
