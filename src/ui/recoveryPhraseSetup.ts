import { createContext, useContext } from 'react';

interface RecoveryPhraseSetup {
  /** In memory only: never in a route param, a log or an error. */
  readonly phrase: string;
  /** Which words to type, counted from 1. */
  readonly positions: readonly number[];
  /** Of the button on step 2, which says what it does. */
  readonly confirmLabel: string;
  /** Of the first backup. */
  readonly state: 'idle' | 'busy' | 'failed';
  /** Makes the first backup with the phrase, then closes both steps. */
  readonly turnOn: () => void;
  readonly retry: () => void;
  /** Asks, then closes both steps and forgets the phrase. Not while the first backup is made. */
  readonly stop: () => void;
}

/** What the steps of setting up a Recovery phrase share. */
export const RecoveryPhraseContext = createContext<RecoveryPhraseSetup | null>(null);

export function useRecoveryPhraseSetup(): RecoveryPhraseSetup {
  const setup = useContext(RecoveryPhraseContext);
  if (!setup) throw new Error('Only inside app/recovery-phrase');
  return setup;
}
