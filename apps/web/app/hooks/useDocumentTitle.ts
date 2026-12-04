import { useEffect, useState } from "react";

/**
 * Current document title, following updates Remix makes on navigation.
 * Starts empty so the server render and the first client render match.
 */
export const useDocumentTitle = () => {
  const [title, setTitle] = useState("");

  useEffect(() => {
    const updateTitle = () => setTitle(document.title);

    updateTitle();

    const observer = new MutationObserver(updateTitle);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });

    return () => observer.disconnect();
  }, []);

  return title;
};
