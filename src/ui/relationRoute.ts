export type RelationParams = {
  friendId: string;
  /** Left out to add one. */
  relationId?: string;
};

/** Opens the Relation sheet: to edit one, or to add one to this Friend. */
export function relationRoute(friendId: string, relationId?: string) {
  const params: RelationParams = relationId ? { friendId, relationId } : { friendId };
  return { pathname: '/relation' as const, params };
}
