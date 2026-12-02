import { describe, expect, it } from 'vitest';

import { FEATURES, featureGroups } from './features.js';

describe('the feature list', () => {
  it('names every feature once, each with a control that delivers it', () => {
    expect(new Set(FEATURES.map((f) => f.name)).size).toBe(FEATURES.length);
    for (const feature of FEATURES) {
      expect(feature.control, feature.name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(feature.description.length, feature.name).toBeGreaterThan(20);
    }
  });

  it('keeps the groups in the order they first appear', () => {
    const groups = featureGroups([
      { group: 'B', name: '1', description: '', control: 'x' },
      { group: 'A', name: '2', description: '', control: 'y' },
      { group: 'B', name: '3', description: '', control: 'z' },
    ]);
    expect(groups.map((g) => [g.group, g.features.map((f) => f.name)])).toEqual([['B', ['1', '3']], ['A', ['2']]]);
  });

  it('says nothing about a missing feature list', () => {
    const text = JSON.stringify(FEATURES).toLowerCase();
    expect(text).not.toContain('reconciled');
    expect(text).not.toContain('community');
  });
});
