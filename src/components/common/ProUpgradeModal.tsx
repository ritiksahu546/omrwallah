import React from 'react';
import { PLATFORM_CONFIG } from '../../config/platformConfig';

interface ProUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPlan: (planName: string) => void;
}

/**
 * Disabled in Phase 1 Free Student Launch.
 * All student features remain 100% free with zero upgrade popups or payment walls.
 */
export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = () => {
  if (!PLATFORM_CONFIG.monetizationEnabled) {
    return null;
  }
  return null;
};
