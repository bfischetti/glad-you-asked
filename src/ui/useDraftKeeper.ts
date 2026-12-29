import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { appDeps } from '@/db/deps';
import { keepDraft, removeDraft } from '@/db/drafts';
import type { DraftOf } from '@/domain/draft';

import { draftKeeper, type DraftKeeper } from './draftKeeper';

/** The keeper of one Capture screen's Draft. It also writes when the app or the screen goes away. */
export function useDraftKeeper(about: DraftOf, existingId: string | undefined): DraftKeeper {
  const db = useSQLiteContext();
  const [keeper] = useState(() =>
    draftKeeper(
      {
        newId: appDeps.newId,
        keep: (id, content) => keepDraft(db, id, about, content),
        remove: (id) => removeDraft(db, id),
      },
      existingId,
    ),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') keeper.flush();
    });
    return () => {
      sub.remove();
      keeper.flush();
    };
  }, [keeper]);
  return keeper;
}
