// Where each marker sits when several share a bar (UI-08). A marker is an
// arrow at a price, on the side it asks for; two on the same bar and side used
// to land on the same pixels, so only the last one showed. Now each is pushed
// further from the bar by the room the markers before it take. Pure: the same
// markers always give the same picture, and nothing is hidden.
//
// The order is fixed by the caller: indicators in the order they were added,
// then each indicator's outputs in the order the server declares them.

/** A marker's arrow, in pixels, and the extra room its text label takes under or over it. */
export const ARROW_STEP = 14;
export const LABEL_STEP = 13;

export interface StackItem {
  readonly timestamp: number;
  readonly side: 'above' | 'below';
  readonly labelled: boolean;
}

/** For each marker, in the same order: how many pixels further from the bar it is drawn (0 for the first on its bar and side). */
export function stackOffsets(items: readonly StackItem[]): number[] {
  const used = new Map<string, number>();
  return items.map((item) => {
    const key = `${item.timestamp}:${item.side}`;
    const offset = used.get(key) ?? 0;
    used.set(key, offset + ARROW_STEP + (item.labelled ? LABEL_STEP : 0));
    return offset;
  });
}
