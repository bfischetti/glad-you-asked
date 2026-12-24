import {
  useCallback,
  useContext,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentRef,
  type Ref,
} from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { FormScrollContext } from './FormScrollView';

interface TextFieldProps extends Omit<TextInputProps, 'onFocus' | 'onBlur' | 'onSelectionChange'> {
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
  const form = useContext(FormScrollContext);
  const [focused, setFocused] = useState(false);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  useImperativeHandle(ref, () => field.current!);
  /** iOS ignores `selectTextOnFocus` when the focus comes from `autoFocus`. */
  const selectAll = useRef(Platform.OS === 'ios' && !!input.autoFocus && !!input.selectTextOnFocus);
  const padding = theme.space.md;

  const layout = useRef({ top: 0, height: 0, inputTop: 0, contentHeight: 0, cursor: 0 });
  const length = useRef((input.value ?? '').length);
  const measure = useCallback(() => {
    const { top, height, inputTop, contentHeight, cursor } = layout.current;
    return {
      top,
      height,
      textHeight: Math.min(height, inputTop + contentHeight + 2 * padding),
      cursorAtEnd: cursor >= length.current,
    };
  }, [padding]);
  const changed = (change: Partial<typeof layout.current>) => {
    layout.current = { ...layout.current, ...change };
    form?.onChange(measure);
  };

  return (
    <View
      style={{ gap: theme.space.sm }}
      onLayout={({ nativeEvent }) => {
        changed({ top: nativeEvent.layout.y, height: nativeEvent.layout.height });
      }}
    >
      {hideLabel ? null : (
        <AppText variant="callout" color="textSecondary">
          {label}
        </AppText>
      )}
      <TextInput
        returnKeyType="next"
        {...input}
        ref={field}
        accessibilityLabel={label}
        multiline
        submitBehavior="submit"
        placeholderTextColor={theme.colors.textPlaceholder}
        onFocus={() => {
          setFocused(true);
          form?.onFocus(measure);
          if (selectAll.current) field.current?.setSelection(0, length.current);
          selectAll.current = false;
        }}
        onBlur={() => {
          setFocused(false);
          form?.onBlur(measure);
        }}
        onChangeText={(text) => {
          length.current = text.length;
          input.onChangeText?.(text);
        }}
        onLayout={({ nativeEvent }) => changed({ inputTop: nativeEvent.layout.y })}
        onContentSizeChange={({ nativeEvent }) => {
          changed({ contentHeight: nativeEvent.contentSize.height });
        }}
        onSelectionChange={({ nativeEvent }) => {
          layout.current = { ...layout.current, cursor: nativeEvent.selection.end };
        }}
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
