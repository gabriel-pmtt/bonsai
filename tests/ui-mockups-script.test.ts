// Runs the ui-design mockups script in a temporary project: it deletes folders, so its guards are covered here.
import { writeFileSync, readFileSync, readdirSync, mkdtempSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

import { KIT_ROOT } from "./_helpers";

const SCRIPT = path.join(KIT_ROOT, "agents/skills/ui-design/scripts/mockups.mts");
const BASE = ".tmp/ui-mockups";
let project = "";

beforeEach(() => {
  project = mkdtempSync(path.join(tmpdir(), "ui-mockups-"));
});
afterEach(() => {
  rmSync(project, { force: true, recursive: true });
});

function run(...args: string[]) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: project, encoding: "utf8" });
  return { status: result.status, stderr: result.stderr, stdout: result.stdout.trim() };
}

function write(file: string, content = "x") {
  const full = path.join(project, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const has = (file: string) => existsSync(path.join(project, file));
const list = (dir: string) => readdirSync(path.join(project, dir)).sort();

describe("ui-design mockups script", () => {
  it("start gives each run its own folder and prints only its path", () => {
    const first = run("start", "order-list");
    const second = run("start", "order-list");

    expect(first.stdout).toMatch(/^\.tmp\/ui-mockups\/drafts\/order-list-\w+$/);
    expect(second.stdout).not.toBe(first.stdout);
    expect(second.stdout.split("\n")).toHaveLength(1);
    expect(second.stderr).not.toContain(first.stdout);
    expect(list(BASE)).toEqual(["README.md", "approved", "drafts"]);
    expect(run("start", "../escape").status).toBe(1);
  });

  it("approve keeps the page and its assets, removes only its own draft and warns about loose files", () => {
    const mine = run("start", "order-list").stdout;
    const other = run("start", "order-list").stdout;
    write(`${mine}/index.html`, '<img src="assets/a.png">');
    write(`${mine}/assets/a.png`);
    write(`${mine}/concepts.png`);
    write(`${BASE}/shot.png`);

    const result = run("approve", mine, "order-list");
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${BASE}/approved/order-list/index.html`);
    expect(result.stderr).toContain("shot.png");
    expect(list(`${BASE}/approved/order-list`)).toEqual(["assets", "index.html"]);
    expect([has(mine), has(other), has(`${BASE}/shot.png`)]).toEqual([false, true, true]);
    expect(run("start", "order-list").stderr).toContain("already has an approved screen");
  });

  it("approve replaces an approved screen only with --replace", () => {
    write(`${BASE}/approved/order-list/index.html`, "old");
    write(`${BASE}/approved/order-list/assets/old.png`);
    const draft = run("start", "order-list").stdout;
    write(`${draft}/index.html`, "new");

    expect(run("approve", draft, "order-list").status).toBe(1);
    expect(has(`${draft}/index.html`)).toBe(true);
    expect(readFileSync(path.join(project, BASE, "approved/order-list/index.html"), "utf8")).toBe("old");

    expect(run("approve", draft, "order-list", "--replace").status).toBe(0);
    expect(list(`${BASE}/approved/order-list`)).toEqual(["index.html"]);
    expect(has(draft)).toBe(false);
  });

  it("approve keeps only the image for an image-only pick", () => {
    const draft = run("start", "order-list").stdout;
    write(`${draft}/concepts.png`);
    write(`${draft}/pick.png`);

    expect(run("approve", draft, "order-list").status).toBe(1);
    expect(run("approve", draft, "order-list", "../../../../secret.png").status).toBe(1);
    expect(run("approve", draft, "order-list", `${draft}/pick.png`).status).toBe(0);
    expect(list(`${BASE}/approved/order-list`)).toEqual(["pick.png"]);
  });

  it("approve refuses folders that are not a direct child of drafts/ and pages that would break", () => {
    const draft = run("start", "order-list").stdout;
    write(`${draft}/index.html`, "<img src='./hero.png'>");
    write(`${draft}/nested/index.html`);
    write(`${BASE}/approved/items/index.html`);
    write("src/index.html");

    for (const dir of ["src", ".", `${BASE}/drafts`, `${BASE}/approved/items`, `${draft}/nested`, `${draft}/../../..`]) {
      expect(run("approve", dir, "order-list").stderr).toContain("run dir must be");
    }
    write(`${draft}/hero.png`);
    expect(run("approve", draft, "order-list").stderr).toContain("hero.png");
    expect([has("src/index.html"), has(`${draft}/index.html`), has(`${BASE}/approved/order-list`)]).toEqual([
      true,
      true,
      false,
    ]);
  });
});
