import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface TextFieldProps extends TextInputProps {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  /** Only spoken, when the screen's title already says it. */
  hideLabel?: boolean;
  /** Lines visible before it grows. */
  lines?: number;
}

/** Text wraps, but Return never adds a line. */
export function TextField({ ref, label, hideLabel = false, lines = 1, ...input }: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const padding = theme.space.md;
  return (
    <View style={{ gap: theme.space.sm }}>
      {hideLabel ? null : (
        <AppText variant="callout" color="textSecondary">
          {label}
        </AppText>
      )}
      <TextInput
        returnKeyType="next"
        {...input}
        ref={ref}
        accessibilityLabel={label}
        multiline
        submitBehavior="submit"
        placeholderTextColor={theme.colors.textPlaceholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          theme.type.body,
          styles.input,
          {
            color: theme.colors.text,
            backgroundColor: theme.colors.surface,
            borderColor: focused ? theme.colors.accent : theme.colors.borderStrong,
            borderRadius: theme.radius.md,
            minHeight: Math.max(
              theme.size.minTapTarget,
              lines * theme.type.body.lineHeight + 2 * padding,
            ),
            padding,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, textAlignVertical: 'top' },
});
