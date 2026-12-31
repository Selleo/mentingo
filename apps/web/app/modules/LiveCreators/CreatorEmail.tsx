import { SUPPORTED_LANGUAGES, type SupportedLanguages } from "@repo/shared";
import { isEqual } from "lodash-es";
import { ArrowLeft, ArrowUpRight, ExternalLink, FileText, Mail } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { useAutomationTemplates } from "~/api/queries/useAutomationTemplates";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { Button } from "~/components/ui/button";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { usePlatformLogo } from "~/hooks/usePlatformLogo";
import { cn } from "~/lib/utils";
import { EmailTemplateBlocks } from "~/modules/Admin/EmailTemplates/components/EmailTemplateBlocks";
import { EmailTemplateTextField } from "~/modules/Admin/EmailTemplates/components/EmailTemplateTextField";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { CreatorChanges, CreatorDiffText } from "./CreatorChanges";
import { CreatorCursor } from "./CreatorCursor";
import { CreatorItemBadge } from "./CreatorItemBadge";
import { CreatorItemControls } from "./CreatorItemControls";
import { templateOption } from "./creatorTemplateOptions";
import { useLiveCreator } from "./liveCreatorContext";
import { useCreatorDiff } from "./useCreatorDiff";
import { creatorItemClassName, useCreatorItem } from "./useCreatorItem";

import type { LiveCreatorItem } from "./liveCreator.types";
import type {
  EmailTemplateBlock,
  EmailTemplateVariables,
} from "~/modules/Admin/EmailTemplates/emailTemplates.types";

import "./creatorEmail.css";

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
const documentSchema = z.object({ content: z.array(block) });
const streamedDocument = z.object({ content: z.array(z.unknown()) });
type Props = {
  item: LiveCreatorItem;
  onOpen?: (opener: HTMLButtonElement) => void;
  href?: string;
  savedVariables?: EmailTemplateVariables;
  onBack?: () => void;
  embedded?: boolean;
};

export function CreatorEmail({ item, onOpen, href, onBack, savedVariables, embedded }: Props) {
  const { t } = useTranslation();
  const session = useLiveCreator();
  const draft = useCreatorItem<HTMLElement>(item.id);
  const diff = useCreatorDiff(item.id);
  const uiLanguage = useLanguageStore((state) => state.language);
  const templates = useAutomationTemplates();
  const existing = templates.data?.some(
    ({ reference }) => reference.type === "custom" && reference.id === item.id,
  );
  const option = templateOption(item, uiLanguage);
  const variables: EmailTemplateVariables =
    savedVariables ??
    option.placeholders.map((entry) => ({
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
  const subjects = localized.parse(item.value.subject),
    names = localized.parse(item.value.name);
  const documents = localized.parse(item.value.content);
  const languages = Object.values(SUPPORTED_LANGUAGES).filter(
    (language) => language in names || language in subjects || language in documents,
  );
  const fallbackLanguage = languages.includes(uiLanguage) ? uiLanguage : option.baseLanguage;
  const [pickedLanguage, setPickedLanguage] = useState<SupportedLanguages>();
  const language =
    pickedLanguage && languages.includes(pickedLanguage) ? pickedLanguage : fallbackLanguage;
  const rawSubject = subjects[language],
    rawName = names[language];
  const subject = typeof rawSubject === "string" ? rawSubject : "",
    name = typeof rawName === "string" ? rawName : "";
  const rawContent =
    typeof item.value.content === "object" && item.value.content !== null
      ? Reflect.get(item.value.content, language)
      : undefined;
  const parsed = useMemo(() => documentSchema.safeParse(rawContent), [rawContent]);
  const lastChange = useRef<EmailTemplateBlock[]>();
  const generating = session?.snapshot.status === "generating";
  const parsedBlocks = useMemo(() => {
    if (parsed.success) return parsed.data.content;
    const partial = streamedDocument.safeParse(rawContent);
    if (!generating || !partial.success) return [];
    const completed: EmailTemplateBlock[] = [];
    for (const candidate of partial.data.content) {
      const result = block.safeParse(candidate);
      if (!result.success) break;
      completed.push(result.data);
    }
    return completed;
  }, [parsed, generating, rawContent]);
  // Retain native editor selection across optimistic saves and identical server acknowledgements.
  const blocks =
    lastChange.current && isEqual(lastChange.current, parsedBlocks)
      ? lastChange.current
      : parsedBlocks;
  const preview = Boolean(onOpen || href);
  const disabled = Boolean(generating || href);
  const active = session?.snapshot.activeField;
  const path = generating && active?.itemId === item.id ? active.path : undefined;
  const contentIndex = path?.indexOf("content") ?? -1;
  const writingBody =
    contentIndex >= 0 &&
    (!path?.[contentIndex + 1] ||
      !languages.some((lang) => lang === path[contentIndex + 1]) ||
      path[contentIndex + 1] === language);
  const numeric = path?.slice(contentIndex + 1).find((segment) => /^\d+$/.test(segment));
  const lastBlockIndex = blocks.length - 1;
  const activeBlockIndex = numeric === undefined ? lastBlockIndex : Number(numeric);
  const writingIndex =
    writingBody && blocks.length ? Math.min(activeBlockIndex, lastBlockIndex) : -1;
  const frame = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, [item.id]);
  useEffect(() => {
    const viewport = frame.current;
    const target = viewport?.querySelector<HTMLElement>(
      '[data-email-block-index="' + writingIndex + '"]',
    );
    if (!preview || !viewport || !target) return;
    const delta = target.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom;
    if (delta > 0) viewport.scrollTop += delta;
    else if (target.getBoundingClientRect().top < viewport.getBoundingClientRect().top)
      viewport.scrollTop +=
        target.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
  }, [writingIndex, preview, rawContent]);
  function patch(changes: Record<string, unknown>) {
    if (disabled || !session) return;
    void session
      .edit({ items: [{ ...item, value: { ...item.value, ...changes } }] })
      .catch(() => undefined);
  }
  function change(key: "name" | "subject" | "content", value: unknown) {
    patch({ [key]: { ...localized.parse(item.value[key]), [language]: value } });
  }
  const title = name || t("liveCreator.kind.emailTemplate");
  const body = (previewOnly: boolean) => (
    <EmailTemplateBlocks
      previewOnly={previewOnly}
      embedded={!previewOnly}
      logoUrl={logo.data}
      companyName={branding.data?.companyInformation?.companyName}
      primaryColor={branding.data?.primaryColor}
      blocks={blocks}
      placeholders={option.placeholders}
      onPlaceholdersChange={(placeholders) => patch({ placeholders })}
      variables={variables}
      disabled={disabled}
      blockAdornment={(index) =>
        index === writingIndex && (
          <span className="absolute right-2 top-1 z-10">
            <CreatorCursor itemId={item.id} field="content" />
          </span>
        )
      }
      onChange={(next) => {
        lastChange.current = next;
        change("content", { type: "doc", version: 1, content: next });
      }}
    />
  );
  const subjectDiff = diff.row(`subject:${language}`);
  const contentDiff = diff.row(`content:${language}`);
  const bodyDiff = contentDiff?.detailsOnly ? undefined : contentDiff;
  if (preview)
    return (
      <article
        ref={draft.ref}
        aria-label={title}
        className={cn(
          "group/ai overflow-hidden bg-white text-neutral-900",
          embedded
            ? "border-t border-neutral-100"
            : "rounded-xl border border-neutral-200 shadow-sm",
          creatorItemClassName(draft),
        )}
      >
        <div className="flex items-start gap-2.5 border-b border-neutral-100 px-3.5 py-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-700">
            <Mail className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-mds-8 text-xs text-mds-text-muted">
              {t("liveCreator.kind.emailTemplate")}
              <CreatorItemBadge id={item.id} label={title} />
            </span>
            <p className="break-words text-sm font-semibold leading-5">{title}</p>
          </div>
          <CreatorItemControls id={item.id} label={title} />
          {path?.includes("name") && <CreatorCursor itemId={item.id} field="name" />}
        </div>
        <dl className="px-3.5 py-3">
          <dt className="text-xs text-neutral-600">{t("emailTemplates.ui.subject")}</dt>
          <dd className="mt-1 break-words text-sm font-medium leading-5">
            <CreatorDiffText row={subjectDiff}>
              {subject || t("liveCreator.mail.noSubject")}
            </CreatorDiffText>{" "}
            {path?.includes("subject") && <CreatorCursor itemId={item.id} field="subject" />}
          </dd>
        </dl>
        {blocks.length > 0 ? (
          <div
            ref={frame}
            // A scrollable message needs its own keyboard focus target.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            role="region"
            aria-label={t("liveCreator.mail.body")}
            className="max-h-52 overflow-auto overscroll-contain border-y border-neutral-100 bg-neutral-50 focus-visible:outline-primary-500"
          >
            {bodyDiff ? (
              <CreatorChanges rows={[bodyDiff]} className="bg-white px-3.5 py-3" />
            ) : (
              <div className="creator-mail-miniature">{body(true)}</div>
            )}
          </div>
        ) : (
          <p className="border-y border-neutral-100 bg-neutral-50 px-3.5 py-5 text-sm text-neutral-600">
            {t(
              rawContent !== undefined && !parsed.success
                ? "liveCreator.mail.incomplete"
                : "liveCreator.mail.empty",
            )}{" "}
            {writingBody && <CreatorCursor itemId={item.id} field="content" />}
          </p>
        )}
        <CreatorChanges
          rows={diff.rowsExcept([`subject:${language}`, `content:${language}`])}
          className="px-3.5 py-3"
        />
        <div className="px-2 py-1">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-between text-primary-700"
            asChild={Boolean(href)}
            onClick={onOpen ? (event) => onOpen(event.currentTarget) : undefined}
          >
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {t("liveCreator.mail.open")} <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            ) : (
              <>
                {t("liveCreator.mail.open")} <ArrowUpRight className="size-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      </article>
    );
  return (
    <section
      aria-label={title}
      className="creator-mail-workspace min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-neutral-50"
    >
      <div className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center justify-between gap-2 border-b bg-white px-4 py-2">
        {onBack && (
          <Button ref={back} variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t("liveCreator.mail.back")}
          </Button>
        )}
        {languages.length > 1 && (
          <select
            aria-label={t("emailTemplates.ui.language")}
            className="rounded-md border bg-white px-2 py-1 text-sm"
            value={language}
            onChange={(event) => {
              const selected = languages.find((lang) => lang === event.target.value);
              if (selected) setPickedLanguage(selected);
            }}
          >
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {new Intl.DisplayNames([uiLanguage], { type: "language" }).of(lang)}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="mx-auto max-w-[86rem] space-y-4 p-3 sm:p-5">
        <div className="grid gap-3 rounded-mds-card border border-mds-border bg-mds-bg-surface p-4 sm:grid-cols-2">
          <div>
            <CreatorCursor itemId={item.id} field="name" />
            <EmailTemplateTextField
              label={t("emailTemplates.ui.name")}
              leadingIcon={<FileText className="size-4" />}
              value={name}
              disabled={disabled}
              onChange={(value) => change("name", value)}
            />
          </div>
          <div>
            <CreatorCursor itemId={item.id} field="subject" />
            <EmailTemplateTextField
              label={t("emailTemplates.ui.subject")}
              leadingIcon={<Mail className="size-4" />}
              variables={variables}
              highlightVariables
              value={subject}
              disabled={disabled}
              onChange={(value) => change("subject", value)}
            />
          </div>
          {existing && (
            <fieldset className="border-t pt-3 sm:col-span-2">
              <legend className="sr-only">{t("liveCreator.templateScope")}</legend>
              <RadioGroup
                aria-label={t("liveCreator.templateScope")}
                disabled={disabled}
                className="flex flex-wrap gap-3 sm:gap-6"
                value={item.value.editShared === true ? "shared" : "copy"}
                onValueChange={(scope) => {
                  const value = { ...item.value };
                  if (scope === "shared") value.editShared = true;
                  else delete value.editShared;
                  void session?.edit({ items: [{ ...item, value }] }).catch(() => undefined);
                }}
              >
                {(["copy", "shared"] as const).map((scope) => (
                  <label key={scope} className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value={scope} />
                    {t(
                      scope === "copy" ? "liveCreator.templateCopy" : "liveCreator.templateShared",
                    )}
                  </label>
                ))}
              </RadioGroup>
            </fieldset>
          )}
        </div>
        {(!parsed.success && rawContent !== undefined && !blocks.length) ||
        (generating && !blocks.length) ? (
          <p
            role="status"
            className="rounded-mds-card border border-mds-border bg-mds-bg-surface p-5 text-sm"
          >
            {t(
              rawContent === undefined || parsed.success
                ? "liveCreator.mail.empty"
                : "liveCreator.mail.incomplete",
            )}{" "}
            {writingBody && <CreatorCursor itemId={item.id} field="content" />}
          </p>
        ) : (
          body(Boolean(generating))
        )}
      </div>
    </section>
  );
}
