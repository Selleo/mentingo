import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { useEffect, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "~/components/ui/button";

import { MentionTextarea } from "./MentionTextarea";

import type { KeyboardEvent, ReactNode } from "react";
import type { CourseChatUser } from "~/api/queries/course-chat/courseChatTypes";

/** Filled, roomy discussion field shared by the new-thread composer and thread replies. */
export const courseChatFieldClassName =
  "resize-none overflow-hidden rounded-mds-field border-0 bg-mds-bg-page px-mds-16 py-mds-12 text-base text-mds-text shadow-none placeholder:text-mds-text-placeholder focus-visible:ring-2 focus-visible:ring-primary-200 focus-visible:ring-offset-0";

const courseChatMessageFormSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});

type CourseChatMessageFormValues = z.infer<typeof courseChatMessageFormSchema>;

type CourseChatMessageFormProps = {
  users: CourseChatUser[];
  placeholder: string;
  isSubmitting: boolean;
  onSubmit: (content: string, options: { onSuccess: () => void }) => void;
  formClassName?: string;
  wrapperClassName?: string;
  textareaClassName?: string;
  autoFocus?: boolean;
  /** Shown before the field, e.g. the author's avatar. */
  leading?: ReactNode;
  /** Labelled submit button (send icon + text, e.g. "Publish") instead of the icon-only one. */
  submitLabel?: string;
  testIds?: {
    form?: string;
    input?: string;
    sendButton?: string;
    mentionList?: string;
    mentionOption?: (userId: string) => string;
  };
};

export function CourseChatMessageForm({
  users,
  placeholder,
  isSubmitting,
  onSubmit,
  formClassName,
  wrapperClassName,
  textareaClassName,
  autoFocus,
  leading,
  submitLabel,
  testIds,
}: CourseChatMessageFormProps) {
  const { t } = useTranslation();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const form = useForm<CourseChatMessageFormValues>({
    resolver: zodResolver(courseChatMessageFormSchema),
    defaultValues: { content: "" },
  });
  const content = form.watch("content");

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  const handleSubmit = form.handleSubmit(async (values) => {
    onSubmit(values.content, { onSuccess: () => form.reset() });
  });

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;

    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <form className={formClassName} data-testid={testIds?.form} onSubmit={handleSubmit}>
      {leading}
      <div className={wrapperClassName}>
        <Controller
          control={form.control}
          name="content"
          render={({ field }) => (
            <MentionTextarea
              ref={textareaRef}
              value={field.value}
              onChange={field.onChange}
              onKeyDown={handleKeyDown}
              users={users}
              placeholder={placeholder}
              maxLength={5000}
              className={textareaClassName}
              testIds={{
                input: testIds?.input,
                mentionList: testIds?.mentionList,
                mentionOption: testIds?.mentionOption,
              }}
            />
          )}
        />
        {submitLabel ? (
          <Button
            type="submit"
            size="sm"
            className="gap-x-mds-8 self-end"
            disabled={!content.trim() || isSubmitting}
            data-testid={testIds?.sendButton}
          >
            <Send aria-hidden className="size-4" />
            {submitLabel}
          </Button>
        ) : (
          <Button
            type="submit"
            size="xs"
            className="size-8 self-end rounded-lg p-0"
            aria-label={t("studentCourseView.courseChat.send")}
            disabled={!content.trim() || isSubmitting}
            data-testid={testIds?.sendButton}
          >
            <Send className="size-4" />
          </Button>
        )}
      </div>
    </form>
  );
}
