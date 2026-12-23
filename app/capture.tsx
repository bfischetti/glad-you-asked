import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo } from 'react';

import { saveStandaloneNote } from '@/db/notes';
import { CaptureSequence } from '@/ui/CaptureSequence';

/** Capture: one Standalone note for each Friend picked in "Write about…" (docs/design/screens/03). */
export default function CaptureScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  /** `friendIds` is a comma-separated list, in the order picked. */
  const params = useLocalSearchParams<{ friendIds: string; spokeOn: string }>();
  const friendIds = useMemo(() => params.friendIds.split(','), [params.friendIds]);
  const close = useCallback(() => router.back(), [router]);

  return (
    <CaptureSequence
      friendIds={friendIds}
      initialSpokeOn={params.spokeOn}
      saveNote={(note) => saveStandaloneNote(db, note)}
      onClose={close}
    />
  );
}
