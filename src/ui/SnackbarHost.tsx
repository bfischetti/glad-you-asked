import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Snackbar } from './Snackbar';

type ShowSnackbar = (message: string) => void;

const SnackbarContext = createContext<ShowSnackbar>(() => {});

/**
 * Shows a message on whichever screen comes next, so a screen can close itself and still
 * say what it did. A new message replaces the current one.
 */
export function useSnackbar(): ShowSnackbar {
  return useContext(SnackbarContext);
}

/** Holds the snackbar above all screens. Goes once, around the navigator. */
export function SnackbarHost({ children }: { children: ReactNode }) {
  /** `id` restarts the time and the announcement when the same message is shown again. */
  const [current, setCurrent] = useState<{ id: number; message: string } | null>(null);
  const show = useCallback<ShowSnackbar>(
    (message) => setCurrent((previous) => ({ id: (previous?.id ?? 0) + 1, message })),
    [],
  );
  return (
    <SnackbarContext value={show}>
      <View style={styles.fill}>
        {children}
        {current ? (
          <Snackbar
            key={current.id}
            message={current.message}
            aboveDock
            onHide={() => setCurrent(null)}
          />
        ) : null}
      </View>
    </SnackbarContext>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
