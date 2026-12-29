import type { Migration } from '../migrate';
import { baseline } from './0001-baseline';
import { notebook } from './0002-notebook';
import { reminderTimes } from './0003-reminder-times';
import { dropSituations } from './0004-drop-situations';
import { importantDates } from './0005-important-dates';
import { drafts } from './0006-drafts';

/**
 * Every schema change, in order. Append new migrations as `000N-name.ts`; never edit
 * or reorder a migration that has shipped.
 */
export const migrations: readonly Migration[] = [
  baseline,
  notebook,
  reminderTimes,
  dropSituations,
  importantDates,
  drafts,
];
