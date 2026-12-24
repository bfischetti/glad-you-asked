import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Snackbar } from './Snackbar';

interface SnackbarAction {
  readonly label: string;
  readonly onPress: () => void;
}

/** Returns a way to hide this message early; it leaves any later one alone. */
type ShowSnackbar = (message: string, action?: SnackbarAction) => () => void;

const SnackbarContext = createContext<ShowSnackbar>(() => () => {});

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
  const [current, setCurrent] = useState<{
    id: number;
    message: string;
    action?: SnackbarAction;
  } | null>(null);
  const lastId = useRef(0);
  const hide = useCallback(
    (id: number) => setCurrent((shown) => (shown?.id === id ? null : shown)),
    [],
  );
  const show = useCallback<ShowSnackbar>(
    (message, action) => {
      const id = ++lastId.current;
      setCurrent({ id, message, action });
      return () => hide(id);
    },
    [hide],
  );
  return (
    <SnackbarContext value={show}>
      <View style={styles.fill}>
        {children}
        {current ? (
          <Snackbar
            key={current.id}
            message={current.message}
            action={current.action}
            aboveDock
            onHide={() => hide(current.id)}
          />
        ) : null}
      </View>
    </SnackbarContext>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
