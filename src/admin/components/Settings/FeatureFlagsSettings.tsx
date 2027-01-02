import React from 'react';
import { ToggleRight } from 'lucide-react';
import SettingsCard from './SettingsCard';
import type { FeatureFlag } from '../../pages/Settings';

interface FeatureFlagsSettingsProps {
  featureFlags: FeatureFlag[];
  isLoading: boolean;
  onToggle: (id: string) => void;
  onRolloutChange: (id: string, percentage: number) => void;
}

const FeatureFlagsSettings: React.FC<FeatureFlagsSettingsProps> = ({
  featureFlags,
  isLoading,
  onToggle,
}) => (
  <SettingsCard
    title="Feature Flags"
    description="Toggle supported platform flags. Partial rollouts and custom flags are not supported."
  >
    {isLoading ? (
      <div className="settings-loading">
        <div className="settings-spinner" />
        <span>Loading feature flags...</span>
      </div>
    ) : (
      <div className="feature-flags-list">
        {featureFlags.map((flag) => (
          <article className="feature-flag" key={flag.id}>
            <div className="feature-flag__top">
              <div className="feature-flag__identity">
                <div className="feature-flag__title-row">
                  <h3>{flag.name}</h3>
                  <span
                    className={`feature-flag__status ${
                      flag.isEnabled ? 'is-enabled' : 'is-disabled'
                    }`}
                  >
                    {flag.isEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <p>{flag.description}</p>
              </div>

            </div>

            <div className="feature-flag__controls">
              <div>
                <div className="feature-flag__control-label">
                  <ToggleRight size={16} />
                  Enable Feature
                </div>
                <button
                  type="button"
                  className={`settings-toggle ${flag.isEnabled ? 'is-on' : ''}`}
                  onClick={() => onToggle(flag.id)}
                >
                  <ToggleRight size={17} />
                  {flag.isEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>


            </div>
          </article>
        ))}
      </div>
    )}
  </SettingsCard>
);

export default FeatureFlagsSettings;
