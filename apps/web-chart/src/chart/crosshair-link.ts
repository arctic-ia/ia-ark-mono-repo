// The shared crosshair (UI-21): with the link on, moving the mouse over one
// chart shows a thin vertical line at the same bar time in the others.
// KLineChart cannot draw another chart's crosshair from outside, so the line is
// an overlay of ours, kept in its own group and never saved.

import type { Chart } from 'klinecharts';

export const CROSSHAIR_GROUP = 'aia-linked-crosshair';

type LineChart = Pick<Chart, 'createOverlay' | 'removeOverlay'>;

export class LinkedCrosshair {
  private at: number | undefined;

  constructor(private readonly chart: () => LineChart | undefined) {}

  /** Shows the line at this bar time (milliseconds), or takes it away. */
  show(timestamp: number | undefined): void {
    if (timestamp === this.at) return;
    const chart = this.chart();
    if (chart === undefined) return;
    this.at = timestamp;
    chart.removeOverlay({ groupId: CROSSHAIR_GROUP });
    if (timestamp === undefined) return;
    chart.createOverlay({
      name: 'verticalStraightLine',
      groupId: CROSSHAIR_GROUP,
      lock: true,
      needDefaultPointFigure: false,
      needDefaultXAxisFigure: true,
      points: [{ timestamp }],
      styles: { line: { style: 'dashed', color: '#6b7280', size: 1, dashedValue: [4, 4] } },
    });
  }
}
