import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { saveStandaloneNote } from '@/db/notes';
import { toLocalDate } from '@/domain/localDate';
import { CaptureNote } from '@/ui/CaptureNote';

/** Capture: write one Standalone note (docs/design/screens/03). */
export default function CaptureScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { friendId } = useLocalSearchParams<{ friendId: string }>();
  const [spokeOn, setSpokeOn] = useState(() => toLocalDate(new Date()));
  const close = useCallback(() => router.back(), [router]);

  return (
    <CaptureNote
      friendId={friendId}
      spokeOn={spokeOn}
      onSpokeOnChange={setSpokeOn}
      onSave={async (bullets) => {
        await saveStandaloneNote(db, { friendId, spokeOn, bullets });
        close();
      }}
      onCancel={close}
    />
  );
}
