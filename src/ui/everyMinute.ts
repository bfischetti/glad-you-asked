import { AppState } from 'react-native';

const MS_PER_MINUTE = 60 * 1000;

/**
 * Calls back just after every full minute, which includes local midnight, and whenever the
 * app returns to the foreground, where timers may have been held back. Returns the way to stop.
 */
export function everyMinute(callback: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    // A little late rather than early: at 20:00 a 20:00 Meetup must already have started.
    timer = setTimeout(
      () => {
        callback();
        schedule();
      },
      MS_PER_MINUTE - (Date.now() % MS_PER_MINUTE) + 50,
    );
  };
  schedule();
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') callback();
  });
  return () => {
    clearTimeout(timer);
    subscription.remove();
  };
}
