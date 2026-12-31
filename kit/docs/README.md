# Bonsai

Bonsai syncs two folders into a project: `docs/bonsai/` (engineering conventions) and `.agents/` (AI skills and hooks). They come from `@bonsai-dev/cli`, so every project follows the same rules.

> **Never edit synced files by hand.** The next sync overwrites them. The one file here that belongs to the project is `docs/bonsai/rejected.md`, for rules it chose not to follow.

## How it works

- **It matches the stack.** Syncing looks at the installed packages and picks the docs that apply. Sections about tools the project doesn't use are left out.
- **The project has the final say.** Add or remove skills and docs in `bonsai.json`. The editor suggests the available options.

## Commands

- `pnpm bonsai sync`: creates or updates the synced files.
- `pnpm bonsai check`: fails if a synced file was edited by hand. Safe for CI.
- `pnpm bonsai install-hook`: runs that check before each commit that touches synced files.

## Skills

This project's skills are the ones listed in `bonsai.json`. Each one explains what it does and when to use it.

## Where each rule goes

- **Only for this project** (ports, business rules, scripts): the project's `AGENTS.md`.
- **A Bonsai rule this project won't follow:** the rejected rules file mentioned above.
- **Useful for every project:** suggest it to Bonsai instead of editing the synced files.
