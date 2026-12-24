import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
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

import { phoneStateChanged, unlock, useAppLock, useIsCovered } from './appLock';
import { authenticate, openPasscodeSettings } from './authenticate';
import { hideAlerts } from './hideAlerts';
import { hideInAppSwitcher } from './hideInAppSwitcher';

/**
 * App lock (docs/design/screens/14). Goes once, around everything. It covers the app instead of
 * replacing it, so the owner finds the same screen and text after unlocking.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { enabled, locked, away, opening } = useAppLock();
  const wanted = useIsCovered();
  const [passcodeMissing, setPasscodeMissing] = useState(false);
  const leftAt = useRef<Date | null>(null);
  /** The system's prompt is up. */
  const asking = useRef(false);
  /** It opens by itself once per lock and visit, or cancelling it would bring it right back. */
  const asked = useRef(false);
  const button = useRef<HostInstance>(null);

  const [shown, setShown] = useState(wanted);
  // While rendering, so that there is no frame without it.
  if (wanted && !shown) setShown(true);
  const leaving = shown && !wanted && opening === 0;

  useEffect(() => {
    if (enabled) return hideInAppSwitcher('app-lock');
  }, [enabled]);

  useEffect(() => {
    // It may have changed since the notebook opened.
    phoneStateChanged(AppState.currentState);
    const sub = AppState.addEventListener('change', (state) => {
      // Only this counts as leaving: the system's prompts make the app `inactive`.
      if (state === 'background') {
        leftAt.current ??= new Date();
        // Not when its own prompt did this, as some Android phones have a screen for it.
        if (!asking.current) asked.current = false;
      }
      let locks = false;
      if (state === 'active') {
        locks = leftAt.current !== null && locksOnReturn(leftAt.current, new Date());
        leftAt.current = null;
      }
      phoneStateChanged(state, locks);
    });
    return () => sub.remove();
  }, []);

  // From the moment the cover is up, so that an alert isn't there for a moment on return.
  useEffect(() => {
    if (shown) return hideAlerts();
  }, [shown]);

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
  /**
   * What hides the notebook never has an opacity, and what fades out is another view with a value
   * of its own. A phone can report where a fade ended after the view is gone. With one value for
   * all, that made the next lock screen invisible.
   */
  const inPlace = (content: ReactNode) =>
    leaving ? (
      <FadeOut key="fading" onGone={() => setShown(false)}>
        {content}
      </FadeOut>
    ) : (
      <View
        key="covering"
        style={StyleSheet.absoluteFill}
        importantForAccessibility={Platform.OS === 'ios' ? 'auto' : 'no-hide-descendants'}
      >
        {content}
      </View>
    );

  return (
    <>
      {/* Invisible as well: if the cover ever fails to show, there is still nothing to read. */}
      <View
        style={[styles.fill, shown && !leaving && styles.invisible]}
        accessibilityElementsHidden={shown}
        importantForAccessibility={shown ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {!shown ? null : Platform.OS === 'ios' ? (
        <FullWindowOverlay>{inPlace(cover)}</FullWindowOverlay>
      ) : (
        <>
          {/* What is on show until the dialog is, and what fades out after it. */}
          {inPlace(<AppCover />)}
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

function FadeOut({ onGone, children }: { onGone: () => void; children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const gone = useEffectEvent(onGone);
  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: reduceMotion ? motion.duration.instant : motion.duration.fast,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => finished && gone());
    return () => fade.stop();
  }, [opacity, reduceMotion]);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity }]}
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, invisible: { opacity: 0 } });
