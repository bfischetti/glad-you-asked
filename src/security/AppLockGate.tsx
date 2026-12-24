import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  BackHandler,
  Keyboard,
  Modal,
  Platform,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { locksOnReturn } from '@/domain/appLock';
import { t } from '@/i18n';
import { motion } from '@/theme/tokens';
import { AppCover } from '@/ui/AppCover';
import { useReduceMotion } from '@/ui/useReduceMotion';

import { lock, unlock, useAppLock } from './appLock';
import { authenticate, openPasscodeSettings } from './authenticate';
import { hideInAppSwitcher } from './hideInAppSwitcher';

/** iOS starts as `unknown`, which isn't away. */
const isAwayIn = (state: string | null | undefined) =>
  state === 'inactive' || state === 'background';

/**
 * App lock (docs/design/screens/14). Goes once, around everything. It covers the app instead of
 * replacing it, so the owner finds the same screen and text after unlocking.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { enabled, locked, opening } = useAppLock();
  const reduceMotion = useReduceMotion();
  const [away, setAway] = useState(() => isAwayIn(AppState.currentState));
  const [passcodeMissing, setPasscodeMissing] = useState(false);
  const leftAt = useRef<Date | null>(null);
  /** The system's prompt is up. */
  const asking = useRef(false);
  /** It opens by itself once per lock and visit, or cancelling it would bring it right back. */
  const asked = useRef(false);
  const button = useRef<HostInstance>(null);

  const wanted = locked || (enabled && away);
  const [shown, setShown] = useState(wanted);
  // While rendering, so that there is no frame without it.
  if (wanted && !shown) setShown(true);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (enabled) return hideInAppSwitcher('app-lock');
  }, [enabled]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // Only this counts as leaving: the system's prompts make the app `inactive`.
      if (state === 'background') {
        leftAt.current ??= new Date();
        // Not when its own prompt did this, as some Android phones have a screen for it.
        if (!asking.current) asked.current = false;
      }
      if (state === 'active') {
        if (enabled && leftAt.current && locksOnReturn(leftAt.current, new Date())) lock();
        leftAt.current = null;
      }
      setAway(isAwayIn(state));
    });
    return () => sub.remove();
  }, [enabled]);

  const ask = async () => {
    if (asking.current) return;
    asking.current = true;
    const answer = await authenticate(t('lock.prompt.unlock')).catch(() => 'refused' as const);
    asking.current = false;
    setPasscodeMissing(answer === 'noPasscode');
    if (answer === 'allowed') {
      // The time in the prompt isn't time away.
      leftAt.current = null;
      unlock();
    } else if (button.current) {
      AccessibilityInfo.sendAccessibilityEvent(button.current, 'focus');
    }
  };

  useEffect(() => {
    if (!locked) {
      asked.current = false;
      return;
    }
    Keyboard.dismiss();
    if (away || asked.current) return;
    asked.current = true;
    void ask();
  }, [locked, away]);

  const leaving = shown && !wanted && opening === 0;
  useEffect(() => {
    if (!leaving) return;
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: reduceMotion ? motion.duration.instant : motion.duration.fast,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => finished && setShown(false));
    return () => {
      fade.stop();
      opacity.setValue(1);
    };
  }, [leaving, opacity, reduceMotion]);

  const cover = (
    <AppCover
      lock={
        locked
          ? {
              passcodeMissing,
              button,
              onPress: () => void (passcodeMissing ? openPasscodeSettings() : ask()),
            }
          : undefined
      }
    />
  );
  const fading = [StyleSheet.absoluteFill, { opacity }];

  return (
    <>
      <View
        style={styles.fill}
        accessibilityElementsHidden={shown}
        importantForAccessibility={shown ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {!shown ? null : Platform.OS === 'ios' ? (
        <FullWindowOverlay>
          <Animated.View style={fading}>{cover}</Animated.View>
        </FullWindowOverlay>
      ) : (
        <>
          {/* What is on show until the dialog is, and what fades out after it. */}
          <Animated.View style={fading} importantForAccessibility="no-hide-descendants">
            <AppCover />
          </Animated.View>
          {/* Only a newer dialog goes on top of dialogs that are open. */}
          {locked || opening > 0 ? (
            <Modal
              transparent
              statusBarTranslucent
              navigationBarTranslucent
              onRequestClose={() => BackHandler.exitApp()}
            >
              {cover}
            </Modal>
          ) : null}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
