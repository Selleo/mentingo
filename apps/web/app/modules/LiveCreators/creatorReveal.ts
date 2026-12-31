/**
 * Keeps AI out of sight on a page until the author points at an element, which carries `group/ai`.
 * Touch screens cannot hover, so the button always shows there.
 */
export const REVEAL_ON_HOVER =
  "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/ai:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:aria-busy:opacity-100 [@media(hover:hover)]:data-[state=open]:opacity-100";
