import { sanitizeRichText } from "@repo/shared";
import { EditorContent, useEditor } from "@tiptap/react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useRichTextContentPolicy } from "~/components/RichText/contentPolicyContext";
import { cn } from "~/lib/utils";

import { normalizeImageEmbedAttributes, parseCredit } from "./extensions/utils/image";
import { baseViewerPlugins, contentViewerPlugins } from "./plugins";
import {
  newsVariantClasses,
  articleVariantClasses,
  defaultClasses,
  contentVariantClasses,
} from "./styles";
import { normalizeMarkdownCode } from "./viewer.utils";
import { RICH_TEXT_VIEWER_VARIANT, type RichTextViewerVariant } from "./viewerTypes";

import type { SupportedLanguages } from "@repo/shared";
import type { Editor } from "@tiptap/react";
import type { VideoCoverageSnapshotChange } from "~/components/VideoPlayer/videoCoverage.types";

type ViewerProps = {
  content: string;
  style?: "default" | "prose";
  className?: string;
  variant?: RichTextViewerVariant;
  editable?: boolean;
  /** In-place course editing keeps the reader's typography and media rendering. */
  onChange?: (html: string) => void;
  onBlur?: () => void;
  onSave?: () => void;
  ariaLabel?: string;
  /** Gets the editor once it exists, for callers that act on blocks (lesson edit mode). */
  onEditorReady?: (editor: Editor) => void;
  onVideoEnded?: (index: number | null) => void;
  videoTitle?: string;
  videoCoverageTracking?: {
    enabled: boolean;
    showCoverageMarkers?: boolean;
    lessonId?: string;
    language?: SupportedLanguages;
    onSnapshotChange?: (change: VideoCoverageSnapshotChange) => void;
    onVideoActivated?: (resourceEntityId: string) => void;
  };
  audioCoverageTracking?: {
    enabled: boolean;
    showCoverageMarkers?: boolean;
    lessonId?: string;
    learningStateId?: string | null;
    language?: SupportedLanguages;
    onSnapshotChange?: (change: VideoCoverageSnapshotChange) => void;
    onAudioActivated?: (resourceEntityId: string) => void;
  };
};

const Viewer = ({
  content,
  style,
  className,
  variant = RICH_TEXT_VIEWER_VARIANT.DEFAULT,
  editable = false,
  onChange,
  onBlur,
  onSave,
  ariaLabel,
  onEditorReady,
  onVideoEnded,
  videoTitle,
  videoCoverageTracking,
  audioCoverageTracking,
}: ViewerProps) => {
  const { t } = useTranslation();
  const variantStyles = {
    default: {
      wrapper: "",
      editor: [],
      content: "",
    },
    article: {
      wrapper: articleVariantClasses.wrapper,
      editor: [articleVariantClasses.layout],
      content: ["prose prose-neutral max-w-none", articleVariantClasses.links].join(" "),
    },
    news: {
      wrapper: newsVariantClasses.wrapper,
      editor: [newsVariantClasses.layout],
      content: ["prose prose-neutral max-w-none", newsVariantClasses.links].join(" "),
    },
    content: {
      wrapper: contentVariantClasses.wrapper,
      editor: [contentVariantClasses.layout],
      content: ["prose prose-neutral max-w-none", contentVariantClasses.links].join(" "),
    },
  } as const;

  const selectedVariant = variantStyles[variant] ?? variantStyles.default;
  const onVideoEndedRef = useRef<typeof onVideoEnded>();

  useEffect(() => {
    onVideoEndedRef.current = onVideoEnded;
  }, [onVideoEnded]);

  const handleVideoEnded = useCallback((index: number | null) => {
    onVideoEndedRef.current?.(index);
  }, []);

  const classNames = cn(
    {
      "prose max-w-none dark:prose-invert prose": style === "prose",
    },
    selectedVariant.wrapper,
    className,
  );

  const editorClasses = cn(
    "h-full flex flex-col",
    defaultClasses.codeBlock,
    defaultClasses.ul,
    defaultClasses.ol,
    defaultClasses.taskList,
    selectedVariant.editor,
  );

  const authoring = Boolean(onChange);
  const extensions = useMemo(() => {
    const plugins =
      variant === RICH_TEXT_VIEWER_VARIANT.DEFAULT ? baseViewerPlugins : contentViewerPlugins;

    if (variant !== RICH_TEXT_VIEWER_VARIANT.CONTENT) return plugins;

    return plugins.map((extension) =>
      match(extension.name)
        .with("authoringBlockId", () => extension.configure({ generateIds: authoring }))
        .with("video", () =>
          extension.configure({
            onVideoEnded: handleVideoEnded,
            videoTitle,
            videoCoverageTracking,
            canEditTranscript: authoring,
          }),
        )
        .with("audio", () => extension.configure({ audioCoverageTracking }))
        .otherwise(() => extension),
    );
  }, [
    audioCoverageTracking,
    authoring,
    handleVideoEnded,
    variant,
    videoCoverageTracking,
    videoTitle,
  ]);

  const mediaPolicy = useRichTextContentPolicy();
  const normalizedContent = useMemo(() => {
    const sanitizedContent = sanitizeRichText(normalizeMarkdownCode(content));

    return mediaPolicy ? mediaPolicy(sanitizedContent) : sanitizedContent;
  }, [content, mediaPolicy]);

  // Echoes from the form must not recreate ProseMirror or move the caret.
  const lastContent = useRef(content);
  const editor = useEditor(
    {
      extensions,
      content: normalizedContent,
      editable: false,
      onUpdate: ({ editor }) => {
        if (!onChange || !editor.isEditable) return;
        lastContent.current = editor.getHTML();
        onChange(lastContent.current);
      },
      onBlur: () => onBlur?.(),
      editorProps: {
        transformPastedHTML: sanitizeRichText,
        handleKeyDown: (_view, event) => {
          if (
            !onSave ||
            !editable ||
            !(event.metaKey || event.ctrlKey) ||
            event.key.toLowerCase() !== "s"
          )
            return false;
          event.preventDefault();
          onSave();
          return true;
        },
        attributes: {
          ...(ariaLabel && { role: "textbox", "aria-label": ariaLabel, "aria-multiline": "true" }),
          class: cn(selectedVariant.content),
        },
      },
    },
    [authoring, authoring ? undefined : normalizedContent],
  );

  useEffect(() => {
    if (!editor || !authoring || lastContent.current === content) return;
    if (editor.getHTML() !== content) editor.commands.setContent(normalizedContent, false);
    lastContent.current = content;
  }, [authoring, content, editor, normalizedContent]);

  useEffect(() => {
    editor?.setEditable(editable, false);
  }, [editor, editable]);

  useEffect(() => {
    if (editor) onEditorReady?.(editor);
  }, [editor, onEditorReady]);

  const creditDocument = editor?.state.doc;
  const credits = useMemo(() => {
    const entries = new Map<
      string,
      { page: number; src: string; alt: string; width: number; height: number; total: number }
    >();
    creditDocument?.descendants((node) => {
      if (node.type.name !== "image") return;
      const attrs = normalizeImageEmbedAttributes(node.attrs);
      const credit = parseCredit(attrs.credit);
      if (credit && attrs.src)
        entries.set(attrs.src, { ...credit, src: attrs.src, alt: attrs.alt ?? "" });
    });
    return Array.from(entries.values());
  }, [creditDocument]);

  if (!editor) return <></>;

  return (
    <article className={classNames}>
      <EditorContent editor={editor} readOnly={!editable} className={editorClasses} />
      {credits.length > 0 && (
        <details className="mt-6 border-t border-neutral-200 pt-3 text-sm text-neutral-600">
          <summary className="cursor-pointer">{t("richText.image.credits")}</summary>
          {credits.map((credit) => (
            <div key={credit.src} className="mt-3">
              <a
                href={"https://commons.wikimedia.org/?curid=" + credit.page}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {credit.alt || "Wikimedia Commons"}
              </a>
              {" · "}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                CC BY 4.0
              </a>
              <a href={credit.src} target="_blank" rel="noreferrer" className="block">
                <img
                  src={credit.src}
                  loading="lazy"
                  alt={t("richText.image.credits") + " · " + credit.alt}
                  className="m-0 h-auto max-w-full"
                  style={{
                    width: credit.width,
                    aspectRatio: credit.width + "/" + (credit.total - credit.height),
                    objectFit: "cover",
                    objectPosition: "bottom",
                  }}
                />
              </a>
            </div>
          ))}
        </details>
      )}
    </article>
  );
};

export const ContentViewer = (props: Omit<ViewerProps, "variant">) => (
  <Viewer {...props} variant={RICH_TEXT_VIEWER_VARIANT.CONTENT} />
);

export default Viewer;
