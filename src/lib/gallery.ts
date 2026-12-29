/** Next to the one from AniList. */
export const MAX_GALLERY = 10;
/** How many someone can prepare at once. */
export const MAX_AT_ONCE = 10;

/** Staff can remove any picture, others what they added. */
export const canRemove = (
  /** Null once their account is gone. */
  addedBy: string | null,
  /** Null when signed out. */
  viewerId: string | null,
  isStaff: boolean,
) => isStaff || (viewerId !== null && addedBy === viewerId);
