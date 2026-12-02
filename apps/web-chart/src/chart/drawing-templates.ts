// Our drawing templates for KLineChart (UI-01): rectangle, circle, triangle
// and the text note. KLineChart's own overlays cover the other tools.

import type { Coordinate, OverlayFigure, OverlayTemplate } from 'klinecharts';
import { getOverlayClass, registerOverlay } from 'klinecharts';

import { DRAWING_TOOLS, NOTE_TOOL } from './drawing-tools.js';

/** While a shape is still being placed, the clicks so far are joined by a line. */
function partial(coordinates: Coordinate[]): OverlayFigure[] {
  return coordinates.length > 1 ? [{ type: 'line', attrs: { coordinates } }] : [];
}

const rectangle: OverlayTemplate = {
  name: 'aiaRectangle',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { polygon: { style: 'stroke_fill', color: 'rgba(37, 99, 235, 0.12)', borderColor: '#2563eb', borderSize: 1 } },
  createPointFigures: ({ coordinates }) => {
    const [a, b] = coordinates;
    if (a === undefined || b === undefined) return [];
    return {
      type: 'polygon',
      attrs: { coordinates: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }] },
    };
  },
};

const circle: OverlayTemplate = {
  name: 'aiaCircle',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { circle: { style: 'stroke_fill', color: 'rgba(37, 99, 235, 0.12)', borderColor: '#2563eb', borderSize: 1 } },
  createPointFigures: ({ coordinates }) => {
    const [centre, edge] = coordinates;
    if (centre === undefined || edge === undefined) return [];
    return { type: 'circle', attrs: { x: centre.x, y: centre.y, r: Math.hypot(edge.x - centre.x, edge.y - centre.y) } };
  },
};

/** An arrow from the first click to the second, with a filled head at the second. */
const arrow: OverlayTemplate = {
  name: 'aiaArrow',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { line: { color: '#2563eb', size: 2 }, polygon: { style: 'fill', color: '#2563eb' } },
  createPointFigures: ({ coordinates }) => {
    const [tail, head] = coordinates;
    if (tail === undefined || head === undefined) return [];
    const angle = Math.atan2(head.y - tail.y, head.x - tail.x);
    const wing = (turn: number): Coordinate => ({ x: head.x - ARROW_HEAD * Math.cos(angle + turn), y: head.y - ARROW_HEAD * Math.sin(angle + turn) });
    return [
      { type: 'line', attrs: { coordinates: [tail, head] } },
      { type: 'polygon', attrs: { coordinates: [head, wing(ARROW_SPREAD), wing(-ARROW_SPREAD)] } },
    ];
  },
};

const ARROW_HEAD = 14;
const ARROW_SPREAD = Math.PI / 7;

const triangle: OverlayTemplate = {
  name: 'aiaTriangle',
  totalStep: 4,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { polygon: { style: 'stroke_fill', color: 'rgba(37, 99, 235, 0.12)', borderColor: '#2563eb', borderSize: 1 } },
  createPointFigures: ({ coordinates }) => (coordinates.length < 3 ? partial(coordinates) : { type: 'polygon', attrs: { coordinates } }),
};

/** A text note pinned to a bar and price. Its text is the overlay's extendData. */
const note: OverlayTemplate<string> = {
  name: NOTE_TOOL,
  totalStep: 2,
  needDefaultPointFigure: true,
  styles: {
    text: {
      style: 'fill',
      color: '#ffffff',
      size: 12,
      backgroundColor: '#2563eb',
      borderRadius: 3,
      paddingLeft: 6,
      paddingRight: 6,
      paddingTop: 3,
      paddingBottom: 3,
    },
  },
  createPointFigures: ({ coordinates, overlay }) => {
    const [at] = coordinates;
    if (at === undefined) return [];
    const text = typeof overlay.extendData === 'string' && overlay.extendData !== '' ? overlay.extendData : 'Note';
    return { type: 'text', attrs: { x: at.x, y: at.y, text, align: 'left', baseline: 'bottom' } };
  },
};

/**
 * KLineChart's own horizontal line, ray and price line, with the trader's name for the line
 * (UI-09, the overlay's extendData) drawn at the left edge of the chart, just above the line.
 * Same name, same behaviour: drawings saved before labels existed load and look as they did.
 */
function labelled(name: string): OverlayTemplate | undefined {
  const Base = getOverlayClass(name);
  if (Base === null) return undefined;
  const own = new Base();
  const { createPointFigures } = own;
  if (createPointFigures === null) return undefined;
  return {
    name,
    totalStep: own.totalStep,
    needDefaultPointFigure: own.needDefaultPointFigure,
    needDefaultXAxisFigure: own.needDefaultXAxisFigure,
    needDefaultYAxisFigure: own.needDefaultYAxisFigure,
    ...(own.performEventPressedMove === null ? {} : { performEventPressedMove: own.performEventPressedMove }),
    ...(own.performEventMoveForDrawing === null ? {} : { performEventMoveForDrawing: own.performEventMoveForDrawing }),
    createPointFigures: (args) => {
      const figures = createPointFigures(args);
      const base: OverlayFigure[] = Array.isArray(figures) ? figures : [figures];
      const text = typeof args.overlay.extendData === 'string' ? args.overlay.extendData : '';
      const at = args.coordinates[0];
      if (text === '' || at === undefined) return base;
      // The price line already prints its price at the line's start; the name goes above that.
      const lift = name === 'priceLine' ? 18 : 3;
      return [...base, { type: 'text', ignoreEvent: true, attrs: { x: 6, y: at.y - lift, text, align: 'left', baseline: 'bottom' } }];
    },
  };
}

let registered = false;

/** Registers our shape and note templates with KLineChart, once per page. */
export function registerDrawingTemplates(): void {
  if (registered) return;
  registered = true;
  registerOverlay(rectangle);
  registerOverlay(circle);
  registerOverlay(triangle);
  registerOverlay(arrow);
  registerOverlay(note);
  for (const tool of DRAWING_TOOLS) {
    if (tool.labelled !== true) continue;
    const template = labelled(tool.name);
    if (template !== undefined) registerOverlay(template);
  }
}
