// `bonsai check-links` command: verifies relative Markdown links across the project resolve to existing files.
import { collectProjectMarkdownFiles, findBrokenRelativeLinks } from "../_private/markdown-links";

/** Scans all project Markdown files (excluding build/vendor directories) and returns any broken relative links. */
export function checkProjectLinks(projectRoot: string) {
  const files = collectProjectMarkdownFiles(projectRoot);
  const brokenLinks = files.flatMap((filePath) =>
    findBrokenRelativeLinks(filePath, projectRoot, { resolveBlocksParent: true }),
  );

  return {
    brokenLinks,
    checkedFiles: files.length,
  };
}

/** Verifies relative Markdown links in `projectRoot`; exits 1 when any link target is missing. */
export function runCheckLinks(projectRoot: string) {
  const { brokenLinks, checkedFiles } = checkProjectLinks(projectRoot);

  if (brokenLinks.length > 0) {
    console.error(`Found ${brokenLinks.length} broken relative markdown link(s):\n`);
    for (const item of brokenLinks) console.error(`  - ${item}`);
    process.exit(1);
  }

  console.log(`Checked ${checkedFiles} markdown file(s): no broken relative links.`);
}
