import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Fills the screen above the keyboard, for screens with a bar right on top of it. Goes
 * inside the bottom safe area, and must reach the bottom of the window, as sheets do.
 */
export function KeyboardFrame({ children }: { children: ReactNode }) {
  return Platform.OS === 'ios' ? (
    <IosKeyboardFrame>{children}</IosKeyboardFrame>
  ) : (
    <KeyboardAvoidingView style={styles.fill} behavior="height">
      {children}
    </KeyboardAvoidingView>
  );
}

/**
 * KeyboardAvoidingView measures from the top, so in a sheet it is short by the gap above
 * the sheet, and it ignores a `keyboardVerticalOffset` that arrives after the keyboard.
 */
function IosKeyboardFrame({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(() => Keyboard.metrics()?.height ?? 0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', (event) => {
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardWillHide', (event) => {
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    <View
      testID="keyboard-frame"
      style={[styles.fill, { paddingBottom: Math.max(0, keyboardHeight - bottom) }]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
