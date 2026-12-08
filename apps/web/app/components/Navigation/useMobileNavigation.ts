import { useEffect } from "react";

import { useNavigationStore } from "./stores/navigationStore";

/** Open state of the menu below the 2xl breakpoint, shared by the top bar toggle and the sidebar. */
export function useMobileNavigation(breakpoint = 1440) {
  const isMobileNavOpen = useNavigationStore((state) => state.isMobileNavOpen);
  const setIsMobileNavOpen = useNavigationStore((state) => state.setIsMobileNavOpen);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= breakpoint) {
        setIsMobileNavOpen(false);
      }
    };

    handleResize();

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [breakpoint, setIsMobileNavOpen]);

  return { isMobileNavOpen, setIsMobileNavOpen };
}
