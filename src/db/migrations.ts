import type { Migration } from './migrate';

/**
 * Every schema change, in order. Append new migrations; never edit or reorder a
 * migration that has shipped.
 */
export const migrations: readonly Migration[] = [
  {
    // v1: empty baseline. Tables arrive with the M1 feature issues.
    version: 1,
    up: async () => {},
  },
];
