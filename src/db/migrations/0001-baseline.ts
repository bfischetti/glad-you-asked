import type { Migration } from '../migrate';

/** v1: empty baseline from the scaffold (#1). Already on dev builds; never edit. */
export const baseline: Migration = {
  version: 1,
  up: async () => {},
};
