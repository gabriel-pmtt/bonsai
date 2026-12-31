#!/usr/bin/env node
// Entrypoint for the `bonsai-posthog-triage` CLI binary.
import { runPosthogTriage } from "./posthog-triage";

try {
  await runPosthogTriage(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
