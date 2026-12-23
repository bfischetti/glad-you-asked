import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { shortenName } from '@/domain/writeAbout';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface PickedFriendsProps {
  friends: readonly { readonly id: string; readonly name: string }[];
  onUnpick: (friendId: string) => void;
}

/** The Friends picked so far, in order, as chips that unpick on tap. */
export function PickedFriends({ friends, onUnpick }: PickedFriendsProps) {
  const theme = useTheme();
  if (friends.length === 0) return null;
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="always"
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={{
        gap: theme.space.sm,
        paddingHorizontal: theme.size.screenPadding,
        paddingVertical: theme.space.sm,
      }}
    >
      {friends.map((friend) => (
        <Pressable
          key={friend.id}
          accessibilityRole="button"
          accessibilityLabel={t('write.unpickA11y', { name: friend.name })}
          testID="write-picked"
          onPress={() => onUnpick(friend.id)}
          hitSlop={{ top: 6, bottom: 6 }}
          style={({ pressed }) => [
            styles.chip,
            {
              minHeight: theme.size.chipHeight,
              borderRadius: theme.radius.pill,
              paddingHorizontal: theme.space.md,
              gap: theme.space.xs,
              backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.accentSoft,
            },
          ]}
        >
          <Ionicons name="checkmark" size={theme.size.iconSmall} color={theme.colors.accentText} />
          <AppText variant="label" color="accentText">
            {shortenName(friend.name)}
          </AppText>
          <Ionicons name="close" size={theme.size.iconSmall} color={theme.colors.accentText} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0 },
  chip: { flexDirection: 'row', alignItems: 'center' },
});
