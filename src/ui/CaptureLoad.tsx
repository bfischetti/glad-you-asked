import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { t } from '@/i18n';

import { CaptureFrame } from './CaptureFrame';
import { ScreenMessage } from './ScreenMessage';
import { SkeletonRows } from './SkeletonRows';

interface CaptureLoadProps<T> {
  /** Null when what Capture was opened for is gone, which leads Home. Must be stable. */
  read: () => Promise<T | null>;
  children: (loaded: T) => ReactNode;
}

/** Reads what Capture needs before it shows a Note: typing in an empty one would replace a Draft. */
export function CaptureLoad<T extends object>({ read, children }: CaptureLoadProps<T>) {
  const router = useRouter();
  const [load, setLoad] = useState<'loading' | 'failed' | { readonly value: T }>('loading');

  const closed = useRef(false);
  /** Once: a second tap while the screen closes would close the one underneath too. */
  const close = useCallback((leave: () => void) => {
    if (closed.current) return;
    closed.current = true;
    leave();
  }, []);

  const start = useCallback(() => {
    read().then(
      (value) => {
        // Its Capture has a Cancel of its own, which would close the screen underneath.
        if (closed.current) return;
        if (value) setLoad({ value });
        else close(() => router.dismissTo('/'));
      },
      () => setLoad('failed'),
    );
  }, [close, read, router]);
  useEffect(start, [start]);

  if (typeof load === 'object') return children(load.value);
  return (
    <CaptureFrame onClose={() => close(() => router.back())}>
      {load === 'loading' ? (
        <SkeletonRows padded={false} />
      ) : (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: start }}
        />
      )}
    </CaptureFrame>
  );
}
