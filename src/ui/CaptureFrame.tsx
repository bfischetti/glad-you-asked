import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/useTheme';

import { ModalHeader } from './ModalHeader';

/** Capture while there is no Note to show yet: loading, or a message. */
export function CaptureFrame({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <SafeAreaView
      style={[
        styles.fill,
        { backgroundColor: theme.colors.background, paddingHorizontal: theme.size.screenPadding },
      ]}
    >
      <ModalHeader onClose={onClose} />
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
