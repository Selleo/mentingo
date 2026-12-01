import { useTranslation } from "react-i18next";
import { z } from "zod";

import { useAutomationTemplates } from "~/api/queries/useAutomationTemplates";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { usePlatformLogo } from "~/hooks/usePlatformLogo";
import { EmailTemplateBlocks } from "~/modules/Admin/EmailTemplates/components/EmailTemplateBlocks";
import { EmailTemplateTextField } from "~/modules/Admin/EmailTemplates/components/EmailTemplateTextField";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { CreatorCursor } from "./CreatorCursor";
import { templateOption } from "./creatorTemplateOptions";
import { useLiveCreator } from "./liveCreatorContext";

import type { LiveCreatorItem } from "./liveCreator.types";
import type { EmailTemplateVariables } from "~/modules/Admin/EmailTemplates/emailTemplates.types";

const paragraph = z.object({
  type: z.literal("paragraph"),
  content: z
    .array(
      z.object({
        type: z.literal("text"),
        text: z.string(),
        marks: z
          .array(
            z.union([
              z.object({ type: z.literal("bold") }),
              z.object({ type: z.literal("italic") }),
              z.object({ type: z.literal("link"), attrs: z.object({ href: z.string() }) }),
            ]),
          )
          .optional(),
      }),
    )
    .optional(),
});
const paragraphs = z.array(paragraph);
const block = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("header"),
    attrs: z.object({ source: z.literal("tenant_branding") }),
  }),
  z.object({ type: z.literal("heading"), content: paragraphs }),
  z.object({ type: z.literal("text"), content: paragraphs }),
  z.object({ type: z.literal("button"), attrs: z.object({ label: z.string(), url: z.string() }) }),
  z.object({
    type: z.literal("image"),
    attrs: z.object({ src: z.string(), alt: z.string(), width: z.number().optional() }),
  }),
  z.object({ type: z.literal("divider"), attrs: z.object({ height: z.number() }).optional() }),
  z.object({ type: z.literal("spacer"), attrs: z.object({ height: z.number() }) }),
  z.object({
    type: z.literal("footer"),
    attrs: z.object({ text: z.string() }),
    content: paragraphs.optional(),
  }),
]);
const localized = z.record(z.unknown()).catch({});
export function CreatorEmail({ item }: { item: LiveCreatorItem }) {
  const { t } = useTranslation();
  const session = useLiveCreator();
  const uiLanguage = useLanguageStore((state) => state.language);
  const templates = useAutomationTemplates();
  const existing = templates.data?.some(
    ({ reference }) => reference.type === "custom" && reference.id === item.id,
  );
  const option = templateOption(item, uiLanguage);
  const variables: EmailTemplateVariables = option.placeholders.map((entry) => ({
    key: entry.name,
    label: entry.label,
    requiredInTemplate: entry.required,
    type: entry.type === "string" || entry.type === "localized_string" ? "text" : entry.type,
    sampleValue:
      entry.sampleValue !== null &&
      typeof entry.sampleValue === "object" &&
      !Array.isArray(entry.sampleValue)
        ? JSON.stringify(entry.sampleValue)
        : (entry.sampleValue ?? ""),
  }));
  const branding = useGlobalSettings();
  const logo = usePlatformLogo();
  const names = localized.parse(item.value.name),
    subjects = localized.parse(item.value.subject),
    documents = localized.parse(item.value.content);
  const language =
    uiLanguage in subjects || uiLanguage in documents
      ? uiLanguage
      : String(item.value.baseLanguage ?? uiLanguage);
  const subject = subjects[language],
    name = names[language];
  const content = z.object({ content: z.array(block) }).safeParse(documents[language]);
  const bodyPreview = content.success
    ? content.data.content
        .flatMap((block) =>
          block.type === "text" || block.type === "heading"
            ? block.content.flatMap(
                (paragraph) => paragraph.content?.map((node) => node.text) ?? [],
              )
            : [],
        )
        .join(" ")
        .slice(0, 180)
    : "";
  function change(key: "name" | "subject" | "content", value: unknown) {
    void session
      ?.edit({
        items: [
          {
            ...item,
            value: {
              ...item.value,
              [key]: { ...localized.parse(item.value[key]), [language]: value },
            },
          },
        ],
      })
      .catch(() => undefined);
  }
  return (
    <details className="min-w-0 flex-1 basis-full rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        {typeof name === "string" ? name : t("liveCreator.kind.emailTemplate")}{" "}
        <CreatorCursor itemId={item.id} />{" "}
        {typeof subject === "string" && <span className="text-muted-foreground"> · {subject}</span>}
        {bodyPreview && (
          <span className="block line-clamp-2 text-xs font-normal text-muted-foreground">
            {bodyPreview}
          </span>
        )}
      </summary>
      <div className="space-y-3 pt-3">
        {existing && (
          <RadioGroup
            aria-label={t("liveCreator.templateScope")}
            value={item.value.editShared === true ? "shared" : "copy"}
            onValueChange={(scope) => {
              const value = { ...item.value };
              delete value.editShared;
              void session
                ?.edit({
                  items: [
                    { ...item, value: scope === "shared" ? { ...value, editShared: true } : value },
                  ],
                })
                .catch(() => undefined);
            }}
          >
            {(["copy", "shared"] as const).map((scope) => (
              <label key={scope} className="flex items-center gap-2 text-sm">
                <RadioGroupItem value={scope} />
                {t(scope === "copy" ? "liveCreator.templateCopy" : "liveCreator.templateShared")}
              </label>
            ))}
          </RadioGroup>
        )}
        <CreatorCursor itemId={item.id} field="name" />
        <EmailTemplateTextField
          label={t("emailTemplates.ui.name")}
          value={typeof name === "string" ? name : ""}
          dense
          onChange={(value) => change("name", value)}
        />
        <CreatorCursor itemId={item.id} field="subject" />
        <EmailTemplateTextField
          label={t("emailTemplates.ui.subject")}
          value={typeof subject === "string" ? subject : ""}
          dense
          onChange={(value) => change("subject", value)}
        />
        <CreatorCursor itemId={item.id} field="content" />
        {content.success && (
          <EmailTemplateBlocks
            logoUrl={logo.data}
            companyName={branding.data?.companyInformation?.companyName}
            primaryColor={branding.data?.primaryColor}
            blocks={content.data.content}
            placeholders={option.placeholders}
            onPlaceholdersChange={(placeholders) =>
              void session
                ?.edit({ items: [{ ...item, value: { ...item.value, placeholders } }] })
                .catch(() => undefined)
            }
            variables={variables}
            disabled={false}
            onChange={(blocks) => change("content", { type: "doc", version: 1, content: blocks })}
          />
        )}
      </div>
    </details>
  );
}
