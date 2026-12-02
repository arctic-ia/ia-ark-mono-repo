import { describe, expect, it } from 'vitest';

import { ChartTypeStore } from './chart-type.js';
import type { KeyValueStorage } from './drawing-store.js';

class Memory implements KeyValueStorage {
  readonly items = new Map<string, string>();
  getItem = (key: string) => this.items.get(key) ?? null;
  setItem = (key: string, value: string) => void this.items.set(key, value);
  removeItem = (key: string) => void this.items.delete(key);
}

describe('chart type store (UI-11)', () => {
  it('candles until another type is saved, per account', () => {
    const memory = new Memory();
    const a = new ChartTypeStore(() => memory, 'a');
    const b = new ChartTypeStore(() => memory, 'b');
    expect(a.load()).toBe('candles');
    a.save('heikin-ashi');
    expect(a.load()).toBe('heikin-ashi');
    expect(b.load()).toBe('candles');
    a.save('candles');
    expect(memory.items.size).toBe(0);
  });

  it('ignores a stored value that is not a type, and works without storage', () => {
    const memory = new Memory();
    memory.setItem('aia.charttype.v1.a', 'renko');
    expect(new ChartTypeStore(() => memory, 'a').load()).toBe('candles');
    const none = new ChartTypeStore(() => undefined, 'a');
    none.save('line');
    expect(none.load()).toBe('candles');
    const throwing = new ChartTypeStore(() => { throw new Error('blocked'); }, 'a');
    expect(throwing.load()).toBe('candles');
    expect(() => throwing.save('line')).not.toThrow();
  });
});
