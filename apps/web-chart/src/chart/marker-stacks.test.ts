import { describe, expect, it } from 'vitest';

import { ARROW_STEP, LABEL_STEP, stackOffsets } from './marker-stacks.js';

const m = (timestamp: number, side: 'above' | 'below', labelled = false) => ({ timestamp, side, labelled });

describe('marker stacks (UI-08)', () => {
  it('one marker sits where it asked', () => {
    expect(stackOffsets([m(1, 'below')])).toEqual([0]);
  });

  it('four unlabelled markers on one bar and side are one arrow apart', () => {
    expect(stackOffsets([m(1, 'above'), m(1, 'above'), m(1, 'above'), m(1, 'above')])).toEqual([0, ARROW_STEP, 2 * ARROW_STEP, 3 * ARROW_STEP]);
  });

  it('a label leaves room for itself before the next marker', () => {
    expect(stackOffsets([m(1, 'below', true), m(1, 'below', true), m(1, 'below')])).toEqual([0, ARROW_STEP + LABEL_STEP, 2 * (ARROW_STEP + LABEL_STEP)]);
  });

  it('the two sides of a bar do not push each other', () => {
    expect(stackOffsets([m(1, 'above'), m(1, 'below'), m(1, 'above'), m(1, 'below')])).toEqual([0, 0, ARROW_STEP, ARROW_STEP]);
  });

  it('different bars do not push each other', () => {
    expect(stackOffsets([m(1, 'below'), m(2, 'below'), m(1, 'below')])).toEqual([0, 0, ARROW_STEP]);
  });

  it('is stable: the same markers in the same order give the same offsets, and removing the last one changes none of the others', () => {
    const all = [m(1, 'above', true), m(1, 'above'), m(1, 'above', true)];
    expect(stackOffsets(all)).toEqual(stackOffsets(all));
    expect(stackOffsets(all.slice(0, 2))).toEqual(stackOffsets(all).slice(0, 2));
  });
});
