import type { MouseEvent } from "react";

// A plain #hash link changes the URL with a POP navigation, and Remix scroll restoration then puts
// the page back where it was. Scroll ourselves and update the hash without a navigation instead.
export const scrollToSection = (event: MouseEvent<HTMLAnchorElement>, sectionId: string) => {
  const target = document.getElementById(sectionId);
  if (!target) return;

  event.preventDefault();
  target.scrollIntoView({ behavior: "smooth" });
  window.history.replaceState(window.history.state, "", `#${sectionId}`);
};
