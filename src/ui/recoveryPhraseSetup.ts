import { createContext, useContext } from 'react';

interface RecoveryPhraseSetup {
  /** In memory only: never in a route param, a log or an error. */
  readonly phrase: string;
  /** Which words to type, counted from 1. */
  readonly positions: readonly number[];
  /** Asks, then closes both steps and forgets the phrase. */
  readonly stop: () => void;
  /** While the first backup is made, nothing can close the steps. */
  readonly setBusy: (busy: boolean) => void;
}

/** What the steps of setting up a Recovery phrase share. */
export const RecoveryPhraseContext = createContext<RecoveryPhraseSetup | null>(null);

export function useRecoveryPhraseSetup(): RecoveryPhraseSetup {
  const setup = useContext(RecoveryPhraseContext);
  if (!setup) throw new Error('Only inside app/recovery-phrase');
  return setup;
}
