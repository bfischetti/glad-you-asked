import { Pressable } from 'react-native';

import type { Relation } from '@/db/relations';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';

interface RelationRowProps {
  relation: Relation;
  onPress: () => void;
}

/** "Sofía · daughter", with the note on a second line. */
export function RelationRow({ relation: { id, name, relation, note }, onPress }: RelationRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      testID={`relation-${id}`}
      accessibilityRole="button"
      accessibilityLabel={[name, relation, note].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: theme.size.minTapTarget,
        justifyContent: 'center',
        paddingVertical: theme.space.xs,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <AppText numberOfLines={2}>{relation ? `${name} · ${relation}` : name}</AppText>
      {note ? (
        <AppText variant="callout" color="textSecondary" numberOfLines={3}>
          {note}
        </AppText>
      ) : null}
    </Pressable>
  );
}
