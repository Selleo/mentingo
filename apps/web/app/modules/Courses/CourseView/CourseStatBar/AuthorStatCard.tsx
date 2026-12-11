import { User } from "lucide-react";
import { useTranslation } from "react-i18next";

import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { cn } from "~/lib/utils";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";

import { getAuthorName } from "./author.utils";

type Author = {
  firstName?: string | null;
  jobTitle?: string | null;
  lastName?: string | null;
  profilePictureUrl?: string | null;
};

type AuthorStatCardProps = {
  author?: Author;
  isAdminExperience: boolean;
  onOpen: () => void;
  showAuthorSection: boolean;
};

export default function AuthorStatCard({
  author,
  isAdminExperience,
  onOpen,
  showAuthorSection,
}: AuthorStatCardProps) {
  const { t } = useTranslation();
  const authorName = getAuthorName(author);

  return (
    <div
      className={cn(
        "flex flex-col gap-y-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-5",
        { "opacity-50": isAdminExperience && !showAuthorSection },
      )}
    >
      <span className="flex items-center gap-x-mds-8 text-base font-bold text-mds-text">
        <User aria-hidden className="size-mds-icon-md text-mds-text-muted" />
        {t("modernCourseView.stats.author")}
      </span>
      <button
        type="button"
        data-testid={COURSE_OVERVIEW_HANDLES.AUTHOR_CARD}
        onClick={onOpen}
        className="group/author flex items-center gap-x-mds-16 rounded-mds-field-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
      >
        <UserAvatar
          userName={authorName}
          profilePictureUrl={author?.profilePictureUrl}
          className="size-14 min-h-14 min-w-14 max-h-14 max-w-14 flex-none"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-y-mds-4">
          <span className="font-mds-display text-base font-semibold text-mds-text transition-colors duration-mds-control group-hover/author:text-primary-700">
            {authorName}
          </span>
          {author?.jobTitle && (
            <span className="text-sm text-mds-text-muted">{author.jobTitle}</span>
          )}
        </span>
      </button>
    </div>
  );
}
