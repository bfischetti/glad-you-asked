import { useWindowDimensions } from 'react-native';

/** Whether text is so large that a button no longer fits beside it and goes below. */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale > 1.5;
}
