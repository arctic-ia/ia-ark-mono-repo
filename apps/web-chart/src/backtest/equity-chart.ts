// The equity and drawdown curves as SVG paths (UI-06). Pure: points in, path
// text out, so the geometry is tested without a browser. Time runs left to
// right by bar time, not by index, so a gap (a weekend on a stock) shows as one.

import type { EquityPointView } from '@aia/client-contract';

export interface CurvePaths {
  /** The equity line. */
  readonly equity: string;
  /** The drawdown, as a filled area hanging from the top of its own strip. */
  readonly drawdown: string;
  readonly min: number;
  readonly max: number;
  /** The deepest drawdown among the points, as a positive amount. */
  readonly deepest: number;
}

const fixed = (n: number): string => (Math.round(n * 10) / 10).toString();

export function curvePaths(points: readonly EquityPointView[], width: number, equityHeight: number, drawdownHeight: number): CurvePaths {
  if (points.length === 0) return { equity: '', drawdown: '', min: 0, max: 0, deepest: 0 };
  const first = points[0] as EquityPointView;
  const last = points.at(-1) as EquityPointView;
  const span = Math.max(1, last.time - first.time);
  const x = (time: number) => ((time - first.time) / span) * width;
  const min = Math.min(...points.map((p) => p.equity));
  const max = Math.max(...points.map((p) => p.equity));
  const range = max - min || 1;
  const y = (equity: number) => equityHeight - ((equity - min) / range) * equityHeight;
  const deepest = Math.max(0, ...points.map((p) => -p.drawdown));
  const dy = (drawdown: number) => (deepest === 0 ? 0 : (-drawdown / deepest) * drawdownHeight);

  const equity = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${fixed(x(p.time))} ${fixed(y(p.equity))}`).join(' ');
  const top = points.map((p) => `L${fixed(x(p.time))} ${fixed(dy(p.drawdown))}`).join(' ');
  const drawdown = `M${fixed(0)} 0 ${top} L${fixed(width)} 0 Z`;
  return { equity, drawdown, min, max, deepest };
}
