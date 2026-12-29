import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import type { FriendListItem } from '@/db/friends';
import type { FriendSearchResult } from '@/domain/friendSearch';
import { t } from '@/i18n';
import { friendDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { FriendRow } from './FriendRow';

type Row = FriendSearchResult<FriendListItem>;

/** One result of the Friend search: a Friend, an Archived friend to unarchive, or "Add". */
export function FriendResultRow({
  row,
  today,
  onPress,
  disabled,
  picked,
}: {
  row: Row;
  today: string;
  onPress: (row: Row) => void;
  disabled: boolean;
  /** For a list that picks several: whether this one is. */
  picked?: boolean;
}) {
  const theme = useTheme();
  const rowStyle = ({ pressed }: { pressed: boolean }) => [
    styles.row,
    {
      minHeight: row.type === 'friend' ? theme.size.rowMinHeight : theme.size.minTapTarget,
      paddingHorizontal: theme.size.screenPadding,
      paddingVertical: theme.space.sm,
      gap: theme.space.md,
      backgroundColor: pressed ? theme.colors.surfacePressed : 'transparent',
    },
  ];

  if (row.type === 'add') {
    const label = t(row.another ? 'write.addAnother' : 'write.add', { name: row.name });
    return (
      <Pressable
        accessibilityRole="button"
        // Without it, the icon's glyph becomes part of the name read out.
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        testID="write-add"
        onPress={() => onPress(row)}
        style={rowStyle}
      >
        <Ionicons
          name="person-add-outline"
          size={theme.size.icon}
          color={theme.colors.accentText}
        />
        <AppText color="accentText" style={styles.grow}>
          {label}
        </AppText>
      </Pressable>
    );
  }

  if (row.type === 'archived') {
    return (
      <Pressable accessibilityRole="button" onPress={() => onPress(row)} style={rowStyle}>
        <AppText color="accentText" style={styles.grow}>
          {t('write.archivedMatch', { name: row.friend.name })}
        </AppText>
      </Pressable>
    );
  }

  return (
    <FriendRow
      name={row.friend.name}
      detail={friendDetail(row.friend, today)}
      picked={picked}
      onPress={() => onPress(row)}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
