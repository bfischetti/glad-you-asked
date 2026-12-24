import { createContext, useContext } from 'react';

import type { useRestore } from './useRestore';

type Restore = ReturnType<typeof useRestore>;

/** What the restore screens share. */
export const RestoreContext = createContext<Restore | null>(null);

export function useRestoreFlow(): Restore {
  const restore = useContext(RestoreContext);
  if (!restore) throw new Error('Only inside app/restore');
  return restore;
}
