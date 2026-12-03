import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import { PersonMention } from "~/components/PersonMention";

import { usePersonSelection } from "./personContext";
import { personText, type PersonLabel } from "./personText";

export function PersonMessageText({ text, mentions }: { text: string; mentions?: PersonLabel[] }) {
  const selection = usePersonSelection();
  const { t } = useTranslation();
  const { visible, spans } = personText(
    text,
    mentions ?? selection?.people ?? [],
    t("aiPerson.unavailable"),
  );
  if (!spans.length) return text;
  return (
    <>
      {spans.map((span, index) => (
        <Fragment key={span.rawStart}>
          {visible.slice(spans[index - 1]?.end ?? 0, span.start)}
          <PersonMention>{visible.slice(span.start, span.end)}</PersonMention>
        </Fragment>
      ))}
      {visible.slice(spans[spans.length - 1].end)}
    </>
  );
}
