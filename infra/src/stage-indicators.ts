// The indicator package on AWS (decision D-14). Indicator source lives in the
// private repository `agentic-investanswers-indicators` (CLAUDE.md rule 5), so
// it is not in this repository's Docker build. `pnpm aws deploy` copies the
// sibling checkout into `.indicators/` (git-ignored, but not docker-ignored)
// right before the image is built, and the platform is told to load it from
// there with AIA_INDICATORS. Tests and node_modules do not go into the image.

import { cpSync, existsSync, rmSync } from 'node:fs';
import { basename } from 'node:path';

/** Where the staged copy sits, relative to the repository root (the image's working directory). */
export const INDICATORS_STAGE_DIR = '.indicators';

/** The AIA_INDICATORS value the platform container gets. */
export const INDICATORS_MODULE = `${INDICATORS_STAGE_DIR}/src/index.ts`;

/** What the image carries: source and the package file, no tests, dependencies or git data. */
export function belongsInImage(path: string): boolean {
  const name = basename(path);
  return name !== 'node_modules' && name !== '.git' && !name.endsWith('.test.ts') && name !== 'pnpm-lock.yaml' && name !== 'README.md';
}

/** Replace `target` with a copy of the indicator repository's `src` and package file. Returns false when `source` is not there. */
export function stageIndicators(source: string, target: string): boolean {
  if (!existsSync(`${source}/src/index.ts`)) return false;
  rmSync(target, { recursive: true, force: true });
  cpSync(`${source}/src`, `${target}/src`, { recursive: true, filter: belongsInImage });
  cpSync(`${source}/package.json`, `${target}/package.json`);
  return true;
}
