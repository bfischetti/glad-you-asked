export type ImportantDateParams = {
  friendId: string;
  /** Left out to add one. */
  dateId?: string;
};

/** Opens the Important date sheet: to edit one, or to add one to this Friend. */
export function importantDateRoute(friendId: string, dateId?: string) {
  const params: ImportantDateParams = dateId ? { friendId, dateId } : { friendId };
  return { pathname: '/important-date' as const, params };
}
