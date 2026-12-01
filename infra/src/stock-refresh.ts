// The daily stock refresh (M1-08b): which stocks, and the command the scheduled
// hydration task runs. The stocks come from the feed plan (config/feeds.json):
// every instrument whose history is served by Massive, so adding a stock to the
// plan adds it here with no other edit. Pure apart from reading that one file.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FEEDS = fileURLToPath(new URL('../../config/feeds.json', import.meta.url));

interface FeedFile {
  readonly instruments?: readonly { readonly symbol?: unknown; readonly history?: readonly { readonly provider?: unknown }[] }[];
}

/** Symbols whose 1-minute history comes from Massive, in plan order. */
export function stockSymbols(text = readFileSync(FEEDS, 'utf8')): string[] {
  const plan = JSON.parse(text) as FeedFile;
  const symbols = (plan.instruments ?? [])
    .filter((i) => (i.history ?? []).some((h) => h.provider === 'massive'))
    .map((i) => i.symbol);
  for (const symbol of symbols) {
    if (typeof symbol !== 'string' || !/^[A-Z0-9.]{1,12}$/.test(symbol)) throw new Error(`config/feeds.json: "${String(symbol)}" is not an instrument symbol`);
  }
  return symbols as string[];
}

/**
 * Backfill fetches only days not stored yet, then cooks again the months it
 * touched (M1-17): one request a stock covers every new day, so a daily run is
 * a few requests each, well inside Massive's free-plan pace.
 */
export function refreshCommand(symbols: readonly string[]): string[] {
  return ['tsx', 'apps/hydration/src/backfill.ts', ...symbols.flatMap((symbol) => ['--symbol', symbol])];
}
