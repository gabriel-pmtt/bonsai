// Draws one image with Codex's image tool (the owner's ChatGPT login, no API key) and copies it into the run.
// Usage: node .agents/skills/ui-design/scripts/generate.mts <run-dir> <name> <prompt-file> <landscape|portrait> [ref.png …]
// Writes <run-dir>/<name>.png and <run-dir>/<name>.log. Needs `codex login` (ChatGPT, Plus or above).
import {
  writeFileSync,
  readFileSync,
  copyFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  statSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, join } from "node:path";
import { homedir } from "node:os";

const [runDir, name, promptFile, shape, ...refs] = process.argv.slice(2);

if (!runDir || !name || !promptFile || !shape) {
  console.error(
    "Usage: node .agents/skills/ui-design/scripts/generate.mts <run-dir> <name> <prompt-file> <landscape|portrait> [ref.png …]",
  );
  process.exit(1);
}

const size = shape === "landscape" ? "1536x1024" : shape === "portrait" ? "1024x1536" : null;

if (!size) {
  console.error(`shape must be landscape or portrait (got: ${shape})`);
  process.exit(1);
}

mkdirSync(runDir, { recursive: true });

const codexHome = process.env.CODEX_HOME || join(homedir(), ".codex");
const generatedDir = join(codexHome, "generated_images");
const beforeImages = snapshotPngMtimes(generatedDir);

const promptBody = readFileSync(resolve(promptFile), "utf8");
// Codex rewrites prompts unless told not to, and it can't write into the run dir from its sandbox:
// it only draws, and the image is taken from its own output folder.
const fullPrompt =
  `Use your built-in image generation tool to generate exactly ONE ${size} image ` +
  `(call the tool with only the prompt and the referenced images, no size or quality parameters) ` +
  `from the prompt below. Pass the prompt through verbatim: do not rewrite, shorten or add to it. ` +
  `Pass the attached images along as references. Do not read files, run commands or write files. ` +
  `Answer only with the word done. PROMPT:\n\n${promptBody}`;

const args = ["exec", "--skip-git-repo-check", "-s", "read-only"];
for (const ref of refs) args.push("-i", ref);
args.push("-");

const result = runCodex(args, fullPrompt);
const logOutput = `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? `\n${result.error.message}\n` : ""}`;
const logPath = join(runDir, `${name}.log`);
writeFileSync(logPath, logOutput, "utf8");

if (result.error) {
  console.error(`codex failed (${result.error.message}); see ${logPath}`);
  process.exit(1);
}

if (result.status !== 0) {
  console.error(`codex exited with status ${result.status ?? "unknown"}; see ${logPath}`);
  process.exit(1);
}

const image = findNewestGeneratedImage(generatedDir, beforeImages);

if (!image) {
  console.error(`no image generated; see ${logPath}`);
  process.exit(1);
}

const outputPath = join(runDir, `${name}.png`);
copyFileSync(image, outputPath);
console.log(outputPath);

function runCodex(codexArgs: string[], input: string) {
  const direct = spawnSync("codex", codexArgs, { input, encoding: "utf8" });

  if (process.platform === "win32" && (direct.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") {
    const cmdLine = ["codex", ...codexArgs.map(quoteWinArg)].join(" ");
    return spawnSync(cmdLine, { input, shell: true, encoding: "utf8" });
  }

  return direct;
}

function quoteWinArg(value: string) {
  if (!/[\s"&|<>^()]/.test(value)) return value;
  return `"${value.replace(/"/g, '\\"')}"`;
}

function snapshotPngMtimes(rootDir: string) {
  const mtimes = new Map<string, number>();
  if (!existsSync(rootDir)) return mtimes;

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".png")) {
        mtimes.set(full, statSync(full).mtimeMs);
      }
    }
  };

  walk(rootDir);
  return mtimes;
}

function findNewestGeneratedImage(rootDir: string, before: Map<string, number>) {
  const after = snapshotPngMtimes(rootDir);
  let newestPath: string | null = null;
  let newestMtime = -1;

  for (const [filePath, mtime] of after) {
    const prev = before.get(filePath);
    if (prev !== undefined && mtime <= prev) continue;
    if (mtime > newestMtime) {
      newestMtime = mtime;
      newestPath = filePath;
    }
  }

  return newestPath;
}
