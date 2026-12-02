// The KLineChart indicator template that draws server output (M3-05); the
// mapping itself is indicator-overlay.ts. Kept apart because importing
// KLineChart needs a browser.

import type { Indicator, KLineData } from 'klinecharts';
import { registerIndicator } from 'klinecharts';

import type { OverlayRow } from './indicator-overlay.js';
import { OUTPUT_TEMPLATE, overlayMarkers, overlayOrder, overlayPoints, overlayRows } from './indicator-overlay.js';
import { stackOffsets } from './marker-stacks.js';

const LONG = '#16a34a';
const SHORT = '#dc2626';

let registered = false;

/** Registers the template once per page. */
export function registerOutputTemplate(): void {
  if (registered) return;
  registered = true;
  registerIndicator<OverlayRow, number, number>({
    name: OUTPUT_TEMPLATE,
    series: 'price',
    figures: [],
    calc: (dataList: KLineData[], indicator: Indicator<OverlayRow, number, number>) => overlayRows(dataList, overlayPoints.get(indicator.id)),
    // KLineChart's default recalculates only for new calcParams or figures; a
    // new revision (extendData) means new points, so it recalculates too.
    shouldUpdate: (prev, current) => ({ calc: prev.extendData !== current.extendData, draw: true }),
    draw: ({ ctx, chart, indicator, xAxis, yAxis }) => {
      const { from, to } = chart.getVisibleRange();
      const bars = chart.getDataList().slice(Math.max(0, from), to);
      // Markers of every indicator on this chart stack together (marker-stacks.ts), so this one
      // sees where the others' markers sit; the order is the order the indicators were added.
      // Other charts of a multi-chart layout (UI-21) keep their own points under their own ids.
      const here = new Set(chart.getIndicators({ name: OUTPUT_TEMPLATE }).map((i) => i.id));
      const all = [...overlayPoints.entries()]
        .filter(([id]) => here.has(id))
        .sort(([a], [b]) => (overlayOrder.get(a) ?? 0) - (overlayOrder.get(b) ?? 0))
        .flatMap(([id, data]) => overlayMarkers(bars, data).map((m) => ({ id, ...m })));
      const offsets = stackOffsets(all.map((m) => ({ timestamp: m.timestamp, side: m.marker.side, labelled: m.marker.text !== undefined })));
      all.forEach(({ id, timestamp, marker }, index) => {
        if (id !== indicator.id) return;
        const x = xAxis.convertTimestampToPixel(timestamp);
        const below = marker.side === 'below';
        const away = below ? 1 : -1;
        const tip = yAxis.convertToPixel(marker.price) + away * (4 + (offsets[index] ?? 0));
        const base = tip + away * 10;
        ctx.fillStyle = below ? LONG : SHORT;
        ctx.beginPath();
        ctx.moveTo(x, tip);
        ctx.lineTo(x - 5, base);
        ctx.lineTo(x + 5, base);
        ctx.closePath();
        ctx.fill();
        if (marker.text !== undefined) {
          ctx.font = '11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = below ? 'top' : 'bottom';
          ctx.fillText(marker.text, x, base + away * 2);
        }
      });
      // false: KLineChart still draws the line figures.
      return false;
    },
  });
}
