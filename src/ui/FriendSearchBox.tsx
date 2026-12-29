import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { DecorativeIcon } from './DecorativeIcon';

type FriendSearchBoxProps = Pick<
  TextInputProps,
  'autoFocus' | 'onChangeText' | 'onSubmitEditing' | 'returnKeyType' | 'testID'
> & { value: string; placeholder: string; ref?: Ref<ComponentRef<typeof TextInput>> };

/** The box to search or add a Friend. Return keeps the keyboard open. */
export function FriendSearchBox({ placeholder, ...input }: FriendSearchBoxProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.search,
        {
          backgroundColor: theme.colors.surfaceMuted,
          borderRadius: theme.radius.md,
          paddingHorizontal: theme.space.md,
          minHeight: theme.size.minTapTarget,
          gap: theme.space.sm,
        },
      ]}
    >
      <DecorativeIcon
        name="search"
        size={theme.size.iconSmall}
        color={theme.colors.textSecondary}
      />
      <TextInput
        {...input}
        submitBehavior="submit"
        autoCorrect={false}
        autoCapitalize="words"
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textPlaceholder}
        accessibilityLabel={placeholder}
        style={[theme.type.body, styles.input, { color: theme.colors.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, paddingVertical: 0 },
});
