# Skills

[← README](../README.md)

Skills are instructions that teach an AI agent to do a job the Bonsai way. Every skill below is synced by default, and each project can [keep only the ones it wants](usage.md#choose-what-to-sync).

To use one, ask your agent for it by name, such as "use the `feature` skill to plan the new checkout".

## Build

- **[`feature`](../kit/agents/skills/feature/SKILL.md)**: takes a feature from idea to working code, and keeps its docs up to date.
- **[`ui-design`](../kit/agents/skills/ui-design/SKILL.md)**: explores visual ideas, then builds and polishes the interface.
- **[`execution-plan`](../kit/agents/skills/execution-plan/SKILL.md)**: splits big work into small steps that can be paused and resumed.

## Review

- **[`review-gate`](../kit/agents/skills/review-gate/SKILL.md)**: reviews files or folders for bugs, needless complexity and broken conventions.
- **[`pr-review`](../kit/agents/skills/pr-review/SKILL.md)**: reviews a GitHub pull request and posts the result, without changing code.
- **[`security-gate`](../kit/agents/skills/security-gate/SKILL.md)**: looks for flaws someone could really exploit, in sensitive changes or before a release.
- **[`product-alignment`](../kit/agents/skills/product-alignment/SKILL.md)**: finds contradictions between product and technical docs, without changing them.

## Maintain Bonsai in a project

- **[`bonsai-sync`](../kit/agents/skills/bonsai-sync/SKILL.md)**: sets up Bonsai or updates it.
- **[`bonsai-align`](../kit/agents/skills/bonsai-align/SKILL.md)**: compares the project with the conventions, and can fix what doesn't match.
- **[`bonsai-propose`](../kit/agents/skills/bonsai-propose/SKILL.md)**: suggests an improvement to Bonsai itself.
