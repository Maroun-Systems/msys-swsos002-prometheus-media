/* What a panel action returns to its form. A link is present only once,
   right after it is issued. */
export type ActionState = { ok?: string; error?: string; link?: string };
