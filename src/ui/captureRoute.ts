import type { LocalDate } from '@/domain/localDate';

export type CaptureParams = {
  /** Comma-separated, in the order picked. */
  friendIds: string;
  spokeOn: LocalDate;
};

/** Opens Capture for these Friends, in this order. The only place its params are made. */
export function captureRoute(friendIds: readonly string[], spokeOn: LocalDate) {
  const params: CaptureParams = { friendIds: friendIds.join(','), spokeOn };
  return { pathname: '/capture' as const, params };
}
