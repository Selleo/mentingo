import { useEffect, useState } from "react";

const readVariables = (variables: readonly string[]) => {
  const rootStyle = getComputedStyle(document.documentElement);

  return Object.fromEntries(
    variables.map((variable) => [variable, rootStyle.getPropertyValue(variable).trim()]),
  );
};

// Reads CSS custom properties from :root and keeps them current: ThemeProvider writes the tenant
// palette to the root style, dark mode toggles a class, and some tokens change at breakpoints.
// Pass a stable (module-level) array.
export const useCssVariables = (variables: readonly string[]) => {
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const update = () => setValues(readVariables(variables));

    update();

    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class"],
    });
    window.addEventListener("resize", update);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [variables]);

  return values;
};
