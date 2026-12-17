import { registerPlugin } from '@capacitor/core';
import type { SpotlightItem } from '@/shell/utils/spotlightItems';

/** What of a group Spotlight finds; each kind is replaced as a whole. */
export type SpotlightKind = 'tasks' | 'notes';

interface SpotlightPlugin {
  replace(options: {
    group: string;
    kind: SpotlightKind;
    items: SpotlightItem[];
  }): Promise<void>;
  removeGroups(options: { groups: string[] }): Promise<void>;
  clear(): Promise<void>;
}

/** The iOS app's Core Spotlight index. */
export const spotlight = registerPlugin<SpotlightPlugin>('Spotlight');
