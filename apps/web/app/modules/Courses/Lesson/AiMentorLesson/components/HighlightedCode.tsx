/// <reference types="react-syntax-highlighter" />
import SyntaxHighlighter from "react-syntax-highlighter/dist/esm/prism";
import oneDark from "react-syntax-highlighter/dist/esm/styles/prism/one-dark";

import type { HTMLAttributes } from "react";

type HighlightedCodeProps = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  code: string;
  language: string;
};

export default function HighlightedCode({ code, language, ...props }: HighlightedCodeProps) {
  return (
    <SyntaxHighlighter {...props} PreTag="div" language={language} style={oneDark}>
      {code}
    </SyntaxHighlighter>
  );
}
