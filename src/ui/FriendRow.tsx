import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface FriendRowProps {
  name: string;
  /** Second line: "in touch 3 weeks ago", "no notes yet"… */
  detail: string;
  /** Without it the row is display-only (no chevron, not pressable). */
  onPress?: () => void;
  /** Show the iOS chevron (rows that open the Brief). */
  chevron?: boolean;
  /** For rows that pick Friends: whether this one is. Adds the ○ / ✓ mark. */
  picked?: boolean;
  testID?: string;
}

/** Friend row (DESIGN §9 Rows): name in bodyStrong, detail in callout, min height 64. */
export function FriendRow({ name, detail, onPress, chevron, picked, testID }: FriendRowProps) {
  const theme = useTheme();
  const label = `${name}, ${detail}`;
  const content = (
    <>
      <View style={styles.grow}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {name}
        </AppText>
        <AppText variant="callout" color="textSecondary">
          {detail}
        </AppText>
      </View>
      {chevron && Platform.OS === 'ios' ? (
        <Ionicons
          name="chevron-forward"
          size={theme.size.iconSmall}
          color={theme.colors.textSecondary}
        />
      ) : null}
      {picked !== undefined ? (
        <Ionicons
          name={picked ? 'checkmark-circle' : 'ellipse-outline'}
          size={theme.size.icon}
          color={picked ? theme.colors.accent : theme.colors.textSecondary}
        />
      ) : null}
    </>
  );
  const base = [
    styles.row,
    {
      minHeight: theme.size.rowMinHeight,
      paddingHorizontal: theme.size.screenPadding,
      paddingVertical: theme.space.sm,
      gap: theme.space.md,
    },
  ];

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} testID={testID} style={base}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={picked ? t('write.pickedA11y', { name: label }) : label}
      testID={testID}
      onPress={onPress}
      android_ripple={{ color: theme.colors.surfacePressed }}
      style={({ pressed }) => [
        base,
        Platform.OS === 'ios' && pressed ? { backgroundColor: theme.colors.surfacePressed } : null,
      ]}
    >
      {content}
    </Pressable>
  );
}

export function RowSeparator() {
  const theme = useTheme();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: theme.colors.border,
        marginLeft: theme.size.screenPadding,
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
