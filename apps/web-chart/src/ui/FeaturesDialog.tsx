// What ships (UI-07): a read-only list of the chart's features, opened from the
// toolbar. The list itself is `features.ts`.

import { FEATURES, featureGroups } from './features.js';

export interface FeaturesDialogProps {
  readonly onClose: () => void;
}

export function FeaturesDialog({ onClose }: FeaturesDialogProps) {
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="settings features"
        role="dialog"
        aria-modal="true"
        aria-labelledby="features-title"
        data-testid="features-dialog"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 id="features-title">What this chart offers</h2>
        {featureGroups(FEATURES).map(({ group, features }) => (
          <section key={group}>
            <h3>{group}</h3>
            <ul>
              {features.map((feature) => (
                <li key={feature.name} data-testid="feature" data-control={feature.control}>
                  <strong>{feature.name}</strong>
                  <span>{feature.description}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div className="actions">
          <span />
          <button type="button" data-testid="features-close" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
