import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { offsetToReveal } from './useRevealBullet';

/** Where a field is, for scrolling to it. */
export interface FieldPosition {
  /** From the top of the form. */
  readonly top: number;
  /** With its label and error. */
  readonly height: number;
  /** Down to the end of the text, without the empty lines below it. */
  readonly textHeight: number;
  readonly cursorAtEnd: boolean;
}

type Measure = () => FieldPosition;

interface FormScroll {
  onFocus(field: Measure): void;
  onBlur(field: Measure): void;
  /** The field moved, or its size or text changed. */
  onChange(field: Measure): void;
}

/** How a `TextField` tells the form around it where it is. */
export const FormScrollContext = createContext<FormScroll | null>(null);

/**
 * Scrolls a form of `TextField`s, which must be its direct children or in a `FieldRow`, and
 * keeps the one being typed in above the keyboard. Goes inside a `KeyboardFrame`. Android scrolls
 * by itself.
 */
export function FormScrollView({
  children,
  gap = 'lg',
}: {
  children: ReactNode;
  gap?: 'sm' | 'lg';
}) {
  const theme = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const view = useRef({ top: 0, height: 0 });
  const focused = useRef<Measure | null>(null);

  const reveal = useCallback(() => {
    if (Platform.OS !== 'ios' || !focused.current || view.current.height === 0) return;
    const { top, height, textHeight, cursorAtEnd } = focused.current();
    // One that doesn't fit whole shows its text, rather than empty lines.
    const shown = height <= view.current.height ? height : textHeight;
    const y = offsetToReveal({ top, height: shown }, view.current, cursorAtEnd);
    if (y === null) return;
    view.current = { ...view.current, top: y };
    scroll.current?.scrollTo({ y, animated: true });
  }, []);

  const form = useMemo<FormScroll>(
    () => ({
      onFocus: (field) => {
        focused.current = field;
        reveal();
      },
      // The next field can get the focus before this one loses it.
      onBlur: (field) => {
        if (focused.current === field) focused.current = null;
      },
      onChange: (field) => {
        if (focused.current === field) reveal();
      },
    }),
    [reveal],
  );

  return (
    <FormScrollContext value={form}>
      <ScrollView
        ref={scroll}
        testID="form-scroll"
        style={styles.fill}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          view.current = { ...view.current, top: nativeEvent.contentOffset.y };
        }}
        // Also when the keyboard opens.
        onLayout={({ nativeEvent }) => {
          view.current = { ...view.current, height: nativeEvent.layout.height };
          reveal();
        }}
        contentContainerStyle={{
          paddingHorizontal: theme.size.screenPadding,
          paddingVertical: theme.space.lg,
          gap: theme.space[gap],
        }}
      >
        {children}
      </ScrollView>
    </FormScrollContext>
  );
}

/** `TextField`s side by side in a `FormScrollView`, sharing the width. */
export function FieldRow({ children }: { children: readonly ReactNode[] }) {
  const theme = useTheme();
  const form = useContext(FormScrollContext);
  const rowTop = useRef(0);
  const inRow = useMemo<FormScroll | null>(() => {
    if (!form) return null;
    /** The form tells fields apart by their function, so each needs the same one every time. */
    const measures = new Map<Measure, Measure>();
    const inForm = (field: Measure): Measure => {
      const known = measures.get(field);
      if (known) return known;
      const measure = () => {
        const position = field();
        return { ...position, top: rowTop.current + position.top };
      };
      measures.set(field, measure);
      return measure;
    };
    return {
      onFocus: (field) => form.onFocus(inForm(field)),
      onBlur: (field) => form.onBlur(inForm(field)),
      onChange: (field) => form.onChange(inForm(field)),
    };
  }, [form]);
  return (
    <FormScrollContext value={inRow}>
      <View
        style={[styles.row, { gap: theme.space.lg }]}
        onLayout={({ nativeEvent }) => {
          rowTop.current = nativeEvent.layout.y;
        }}
      >
        {children.map((field, index) => (
          <View key={index} style={styles.fill}>
            {field}
          </View>
        ))}
      </View>
    </FormScrollContext>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
});
