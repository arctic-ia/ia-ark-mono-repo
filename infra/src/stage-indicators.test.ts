import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { INDICATORS_MODULE, belongsInImage, stageIndicators } from './stage-indicators.js';

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ind-src-'));
  mkdirSync(`${dir}/src`, { recursive: true });
  mkdirSync(`${dir}/node_modules/x`, { recursive: true });
  writeFileSync(`${dir}/src/index.ts`, 'export const indicators = [];');
  writeFileSync(`${dir}/src/sma.ts`, 'export const sma = 1;');
  writeFileSync(`${dir}/src/sma.test.ts`, 'test');
  writeFileSync(`${dir}/package.json`, '{"name":"x"}');
  writeFileSync(`${dir}/node_modules/x/y.js`, 'x');
  return dir;
}

describe('staging the indicator package for the image (D-14)', () => {
  it('copies source and package file, and leaves tests and dependencies out', () => {
    const source = repo();
    const target = join(mkdtempSync(join(tmpdir(), 'ind-out-')), '.indicators');
    expect(stageIndicators(source, target)).toBe(true);
    expect(readFileSync(`${target}/src/sma.ts`, 'utf8')).toBe('export const sma = 1;');
    expect(existsSync(`${target}/package.json`)).toBe(true);
    expect(existsSync(`${target}/src/sma.test.ts`)).toBe(false);
    expect(existsSync(`${target}/node_modules`)).toBe(false);
  });

  it('replaces an older copy whole', () => {
    const source = repo();
    const target = join(mkdtempSync(join(tmpdir(), 'ind-out-')), '.indicators');
    mkdirSync(`${target}/src`, { recursive: true });
    writeFileSync(`${target}/src/old.ts`, 'old');
    stageIndicators(source, target);
    expect(existsSync(`${target}/src/old.ts`)).toBe(false);
  });

  it('says so when the repository is not there', () => {
    expect(stageIndicators(join(tmpdir(), 'no-such-indicators'), join(tmpdir(), 'unused'))).toBe(false);
  });

  it('points the platform at the staged entry file', () => {
    expect(INDICATORS_MODULE).toBe('.indicators/src/index.ts');
    expect(belongsInImage('a/b/sma.test.ts')).toBe(false);
    expect(belongsInImage('a/b/sma.ts')).toBe(true);
  });
});
