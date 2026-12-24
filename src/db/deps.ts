import { randomUUID } from 'expo-crypto';

/** What repositories need from the outside world; tests pass fixed values. */
export interface RepoDeps {
  now(): Date;
  /** A random UUID for a new row. */
  newId(): string;
}

export const appDeps: RepoDeps = {
  now: () => new Date(),
  newId: () => randomUUID(),
};
