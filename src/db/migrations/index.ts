import type { Migration } from '../migrate';
import { baseline } from './0001-baseline';
import { notebook } from './0002-notebook';

/**
 * Every schema change, in order. Append new migrations as `000N-name.ts`; never edit
 * or reorder a migration that has shipped.
 */
export const migrations: readonly Migration[] = [baseline, notebook];
