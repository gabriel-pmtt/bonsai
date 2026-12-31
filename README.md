<div align="center">

<img src="docs/assets/banner.svg" alt="Bonsai: Bunch Of Norms, Shortcuts & AI" width="100%">

**My engineering conventions, AI skills and TypeScript packages, synced into any repo with one command.**

[![npm](https://img.shields.io/npm/v/@bonsai-dev/cli?label=npm)](https://www.npmjs.com/package/@bonsai-dev/cli)
[![CI](https://github.com/gabriel-pmtt/bonsai/actions/workflows/ci.yml/badge.svg)](https://github.com/gabriel-pmtt/bonsai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

React · Expo · TanStack Start · Node · tRPC · Drizzle · Postgres · Redis

</div>

## Why?

Every new project started the same way: copy the ESLint config, rewrite the same helpers, and explain the same rules to the AI. Again.

Now it's all in one place, and every repo grows in the same shape.

## How it works

<img src="docs/assets/sync-flow.svg" alt="Bonsai reads the stack of your project and, with one command, adds matching conventions, AI skills and a drift check." width="100%">

1. **It reads your stack.** Bonsai checks which packages your project already uses.
2. **It brings what fits.** You get the conventions for those tools, plus skills that teach your AI agent to follow them. They're plain files in your repo, so your team and your agent read the same rules.
3. **It stays in shape.** When the kit improves, update it and sync again. If someone edits a synced file by hand, the check catches it.

Your application code stays untouched. The ready-made packages below are optional, so you add them only when you want them.

## Get started

Pick how far you want to go. Each prompt goes in your AI coding agent, opened in your project.

### 👀 Just curious

Nothing to install. Paste this:

```text
Read https://github.com/gabriel-pmtt/bonsai and look at my project.
Explain in simple terms what Bonsai does and which parts would help me here.
Don't install or change anything.
```

### 🔍 Review my project

See how your code compares to these conventions. On a new branch, run:

```bash
pnpm add -D @bonsai-dev/cli
pnpm bonsai sync
```

Then paste this:

```text
Bonsai was just added to this project. Find its skill for auditing a project
against the conventions, and use it in read-only mode.
Don't edit anything. Explain each finding and tell me which ones are worth fixing first.
```

The review measures your project against my conventions, not against every good way to build software. A different choice isn't always a wrong one.

### 🌱 Use it for real

Run the same two commands, then paste this:

```text
Bonsai was just added to this project. Find its skill for first-time setup and follow it.
Don't refactor my application code. Finish with a list of what I could migrate.
```

Your agent connects the conventions to your project and leaves everything uncommitted for you to review. Prefer to do it by hand? Follow the [usage guide](docs/usage.md).

## What's inside

### 📐 Norms

Short, opinionated docs on architecture, React, Expo, tRPC, Drizzle, testing and more. `@bonsai-dev/eslint` turns the rules a linter can check into lint errors.

### ✂️ Shortcuts

Small, independent packages. Install only what you need.

- **Data:** query Postgres, cache results and fetch from React.
- **Files:** validate uploads, process images and store them.
- **Email:** build and send transactional emails.
- **Logs and errors:** return typed errors and know what broke.
- **Lint:** catch broken conventions while you type.

[See all packages →](docs/packages.md)

### 🤖 AI

Skills that teach AI agents to build, review and secure code my way.

- **Build:** take a feature from idea to working code.
- **Design:** explore, build and polish interfaces.
- **Review:** find bugs and broken conventions, in a change or a pull request.
- **Secure:** ask "how could someone abuse this?"
- **Align:** compare a whole project with the conventions.

[See all skills →](docs/skills.md)

## Under the hood

- **Docs adapt to the project.** Sections about tools you don't use are left out during sync.
- **Docs are tested like code.** CI fails if an example imports something the packages don't export, or if a link is broken.
- **Drift gets caught.** `pnpm bonsai check` fails when a synced file was edited by hand.
- **It follows its own rules.** This repo is linted with `@bonsai-dev/eslint`.
- **The CLI has no runtime dependencies.** Each package is versioned and published on its own.

[See how Bonsai maintains itself →](docs/internals.md)

### Where things live

Everything inside `kit` is made for other projects. The rest only maintains this repo.

| Folder | What it holds |
| --- | --- |
| [Docs](kit/docs) | conventions, copied into projects |
| [Skills and hooks](kit/agents) | instructions for AI agents, copied into projects |
| [CLI](kit/packages/cli) | the command that does the copying |
| [TypeScript packages](kit/packages/typescript) | independent libraries, installed one by one |
| [Guides](docs) | how to use, maintain and publish Bonsai |
| [Scripts](scripts) | build steps and maintenance tools |
| [Tests](tests) | checks that cover the whole repo |
| [Repo skills](.agents/skills) | skills for maintaining Bonsai itself |
| [Automations](automations) | prompts for agents that run on a schedule |

## House rules

1. **Make mistakes impossible.** Good APIs beat good intentions.
2. **If a linter can catch it, a human shouldn't have to.**
3. **Run it.** Tests prove more than confidence does.
4. **Write docs last.** Only for what needs judgment.

## Should you use it?

It's built around how I work, so expect opinions. Use it as is, fork it, or steal the parts you like.

## License

[MIT](LICENSE). Take a cutting, leave a star. 🌳
