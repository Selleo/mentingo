import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { personMentionClass } from "~/components/PersonMention";

import { usePersonSelection } from "./personContext";
import { personText, type PersonLabel } from "./personText";

type MarkdownNode = {
  type: string;
  tagName?: string;
  value?: string;
  children?: MarkdownNode[];
  properties?: Record<string, unknown>;
};

/** Transform text nodes after parsing. Directory labels can never introduce Markdown or links. */
export function useMentionMarkdown(mentions?: PersonLabel[]) {
  const selection = usePersonSelection();
  const people = mentions ?? selection?.people;
  const { t } = useTranslation();
  return useMemo(
    () => () => {
      function visit(node: MarkdownNode) {
        if (!people || !node.children || node.tagName === "code" || node.tagName === "pre") return;
        node.children = node.children.flatMap((child): MarkdownNode[] => {
          // Older replies sometimes wrapped a single mention in Markdown inline code.
          const codeText =
            child.tagName === "code" && child.children?.length === 1
              ? child.children[0].value?.trim()
              : undefined;
          let text = child.type === "text" ? child.value : undefined;
          if (codeText && /^@person_[1-9]\d*$/.test(codeText)) text = codeText;
          if (!text?.includes("@person_")) {
            visit(child);
            return [child];
          }
          const { visible, spans } = personText(text, people, t("aiPerson.unavailable"));
          const nodes: MarkdownNode[] = [];
          let offset = 0;
          for (const span of spans) {
            nodes.push({ type: "text", value: visible.slice(offset, span.start) });
            const label = { type: "text", value: visible.slice(span.start, span.end) };
            nodes.push(
              people.some((person) => person.ref === span.ref)
                ? {
                    type: "element",
                    tagName: "span",
                    properties: {
                      className: personMentionClass.split(" "),
                      "data-person-mention": "",
                    },
                    children: [label],
                  }
                : label,
            );
            offset = span.end;
          }
          nodes.push({ type: "text", value: visible.slice(offset) });
          return nodes;
        });
      }
      return visit;
    },
    [people, t],
  );
}
