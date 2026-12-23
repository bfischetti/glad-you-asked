import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getFriend } from '@/db/friends';
import {
  addRelation,
  getRelation,
  removeRelation,
  updateRelation,
  type RelationDetails,
} from '@/db/relations';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { ModalHeader } from '@/ui/ModalHeader';
import { RelationForm } from '@/ui/RelationForm';
import type { RelationParams } from '@/ui/relationRoute';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';

type Load = 'loading' | 'failed' | { friendName: string; initial: RelationDetails };

/** Add, edit or remove a Relation of a Friend (docs/design/screens/06). */
export default function RelationScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const { friendId, relationId } = useLocalSearchParams<RelationParams>();
  const [load, setLoad] = useState<Load>('loading');

  const read = useCallback(() => {
    Promise.all([getFriend(db, friendId), relationId ? getRelation(db, relationId) : null]).then(
      ([friend, stored]) =>
        setLoad(
          friend && (stored || !relationId)
            ? {
                friendName: friend.name,
                initial: {
                  name: stored?.name ?? '',
                  relation: stored?.relation ?? '',
                  note: stored?.note ?? '',
                },
              }
            : 'failed',
        ),
      () => setLoad('failed'),
    );
  }, [db, friendId, relationId]);
  useEffect(read, [read]);

  if (typeof load === 'object') {
    return (
      <RelationForm
        {...load}
        onSave={async (details) => {
          if (relationId) await updateRelation(db, relationId, details);
          else await addRelation(db, friendId, details);
          router.back();
        }}
        onRemove={
          relationId
            ? async () => {
                await removeRelation(db, relationId);
                router.back();
              }
            : undefined
        }
        onClose={router.back}
      />
    );
  }

  return (
    <SafeAreaView
      style={[
        styles.fill,
        { backgroundColor: theme.colors.background, paddingHorizontal: theme.size.screenPadding },
      ]}
    >
      <ModalHeader onClose={router.back} />
      {load === 'loading' ? (
        <SkeletonRows padded={false} />
      ) : (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: read }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
