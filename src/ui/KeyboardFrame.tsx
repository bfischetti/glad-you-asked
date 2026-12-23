import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Fills the screen above the keyboard, for screens with a bar right on top of it. Goes
 * inside the bottom safe area, and must reach the bottom of the window, as sheets do.
 *
 * Not KeyboardAvoidingView: it goes by where it was when the keyboard opened. In an iOS
 * sheet it is short by the gap above the sheet, and on Android anything that appears above
 * it later pushes the bar behind the keyboard.
 */
export function KeyboardFrame({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const isIos = Platform.OS === 'ios';
  const [keyboardHeight, setKeyboardHeight] = useState(() => Keyboard.metrics()?.height ?? 0);

  useEffect(() => {
    // Android has no "will" events.
    const show = Keyboard.addListener(isIos ? 'keyboardWillShow' : 'keyboardDidShow', (event) => {
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener(isIos ? 'keyboardWillHide' : 'keyboardDidHide', (event) => {
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [isIos]);

  // Android reports the height above the navigation bar, iOS above the screen's edge.
  const covered = isIos ? keyboardHeight - bottom : keyboardHeight;
  return (
    <View testID="keyboard-frame" style={[styles.fill, { paddingBottom: Math.max(0, covered) }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
