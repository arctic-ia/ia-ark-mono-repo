// What the chart app ships today (UI-07). Each entry names the control that
// delivers it, so the list cannot drift from the app: a Playwright test opens
// every entry's control, and a feature that is removed or renamed fails it.
// Nothing here is a claim about what is planned; unreleased work is not listed.

export interface Feature {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  /** The data-testid of the control that delivers the feature. */
  readonly control: string;
}

export const FEATURES: readonly Feature[] = [
  { group: 'Chart', name: 'Instruments and timeframes', description: 'Pick an instrument and a timeframe from 1 minute to 1 month. Timeframes outside your plan show locked.', control: 'instrument' },
  { group: 'Chart', name: 'Data freshness', description: 'A badge shows how fresh the bars on screen are, and whether the live connection is up.', control: 'freshness' },
  { group: 'Indicators', name: 'Indicators with settings', description: 'Add an indicator from the list, change its settings, and remove it again.', control: 'indicators' },
  { group: 'Drawings', name: 'Drawing tools', description: 'Draw on the chart, keep a magnet on, lock, hide or clear your drawings; they are saved with your account.', control: 'drawing-panel' },
  { group: 'Backtesting', name: 'Backtest', description: 'Run an indicator\'s entries on past bars and read the totals, equity and drawdown, and every trade; click a trade to see it on the chart.', control: 'backtest-open' },
  { group: 'Import', name: 'Import from TradingView', description: 'Load a chart export (.csv) to see it on the chart, or a watchlist (.txt), which then shows as a list beside the chart to jump between its instruments.', control: 'import-tradingview' },
];

/** Feature groups in the order they are shown. */
export function featureGroups(features: readonly Feature[] = FEATURES): readonly { readonly group: string; readonly features: readonly Feature[] }[] {
  const groups: { group: string; features: Feature[] }[] = [];
  for (const feature of features) {
    const found = groups.find((g) => g.group === feature.group);
    if (found === undefined) groups.push({ group: feature.group, features: [feature] });
    else found.features.push(feature);
  }
  return groups;
}
