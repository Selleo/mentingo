import { Link } from "@remix-run/react";
import { ANNOUNCEMENT_FEEDS, PERMISSIONS, type AnnouncementFeed } from "@repo/shared";
import { isToday, isYesterday } from "date-fns";
import { CheckCheck, Plus, RefreshCw } from "lucide-react";
import { Fragment, useState } from "react";
import { useTranslation } from "react-i18next";

import { useMarkAllAnnouncementsAsRead } from "~/api/mutations/useMarkAllAnnouncementsAsRead";
import { useInfiniteAllAnnouncements } from "~/api/queries/admin/useInfiniteAllAnnouncements";
import { useUnreadAnnouncementsCount } from "~/api/queries/useUnreadAnnouncementsCount";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { Button, buttonVariants } from "~/components/ui/button";
import { PopoverClose } from "~/components/ui/popover";
import { tabNavListClassName, tabNavTriggerClassName } from "~/components/ui/tab-nav";
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { TooltipProvider } from "~/components/ui/tooltip";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { NOTIFICATIONS_HANDLES } from "../handles";

import { CreateAnnouncementDialog } from "./CreateAnnouncementDialog";
import { NotificationAnnouncementItem } from "./NotificationAnnouncementItem";

import type { NotificationsFeed } from "../notifications.types";

export const NOTIFICATIONS_POPOVER_VARIANT = {
  POPOVER: "popover",
  PAGE: "page",
} as const;

type NotificationsPopoverVariant =
  (typeof NOTIFICATIONS_POPOVER_VARIANT)[keyof typeof NOTIFICATIONS_POPOVER_VARIANT];

type NotificationsPopoverProps = {
  className?: string;
  variant?: NotificationsPopoverVariant;
};

export function NotificationsPopover({
  className,
  variant = NOTIFICATIONS_POPOVER_VARIANT.POPOVER,
}: NotificationsPopoverProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const isPageVariant = variant === NOTIFICATIONS_POPOVER_VARIANT.PAGE;

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [activeFeed, setActiveFeed] = useState<AnnouncementFeed>(ANNOUNCEMENT_FEEDS.ALL);

  const { hasAccess: canCreateAnnouncements } = usePermissions({
    required: PERMISSIONS.ANNOUNCEMENT_CREATE,
  });
  const { hasAccess: canDeleteAnnouncements } = usePermissions({
    required: PERMISSIONS.ANNOUNCEMENT_DELETE,
  });

  const { mutate: markAllAsRead, isPending: isMarkingAllRead } = useMarkAllAnnouncementsAsRead();

  const {
    data: allAnnouncementsData,
    fetchNextPage: fetchNextAllAnnouncementsPage,
    hasNextPage: hasNextAllAnnouncementsPage,
    isFetchingNextPage: isFetchingNextAllAnnouncementsPage,
    refetch: refetchAllAnnouncements,
  } = useInfiniteAllAnnouncements({ feed: ANNOUNCEMENT_FEEDS.ALL, language });

  const {
    data: adminAnnouncementsData,
    fetchNextPage: fetchNextAdminAnnouncementsPage,
    hasNextPage: hasNextAdminAnnouncementsPage,
    isFetchingNextPage: isFetchingNextAdminAnnouncementsPage,
    refetch: refetchAdminAnnouncements,
  } = useInfiniteAllAnnouncements({
    feed: ANNOUNCEMENT_FEEDS.ADMIN_ANNOUNCEMENTS,
    language,
  });

  const {
    data: systemAnnouncementsData,
    fetchNextPage: fetchNextSystemAnnouncementsPage,
    hasNextPage: hasNextSystemAnnouncementsPage,
    isFetchingNextPage: isFetchingNextSystemAnnouncementsPage,
    refetch: refetchSystemAnnouncements,
  } = useInfiniteAllAnnouncements({ feed: ANNOUNCEMENT_FEEDS.SYSTEM, language });

  const { data: unreadAnnouncementsCount, refetch: refetchUnreadAnnouncementsCount } =
    useUnreadAnnouncementsCount();

  const unreadCount = unreadAnnouncementsCount?.unreadCount ?? 0;

  const allFeed = {
    announcements: allAnnouncementsData?.pages.flatMap((page) => page.data) ?? [],
    count: allAnnouncementsData?.pages[0]?.pagination.totalItems ?? 0,
    hasMore: hasNextAllAnnouncementsPage,
    isFetchingMore: isFetchingNextAllAnnouncementsPage,
    onLoadMore: fetchNextAllAnnouncementsPage,
    refetch: refetchAllAnnouncements,
  };

  const adminFeed = {
    announcements: adminAnnouncementsData?.pages.flatMap((page) => page.data) ?? [],
    count: adminAnnouncementsData?.pages[0]?.pagination.totalItems ?? 0,
    hasMore: hasNextAdminAnnouncementsPage,
    isFetchingMore: isFetchingNextAdminAnnouncementsPage,
    onLoadMore: fetchNextAdminAnnouncementsPage,
    refetch: refetchAdminAnnouncements,
  };

  const systemFeed = {
    announcements: systemAnnouncementsData?.pages.flatMap((page) => page.data) ?? [],
    count: systemAnnouncementsData?.pages[0]?.pagination.totalItems ?? 0,
    hasMore: hasNextSystemAnnouncementsPage,
    isFetchingMore: isFetchingNextSystemAnnouncementsPage,
    onLoadMore: fetchNextSystemAnnouncementsPage,
    refetch: refetchSystemAnnouncements,
  };

  const feeds = {
    [ANNOUNCEMENT_FEEDS.ALL]: allFeed,
    [ANNOUNCEMENT_FEEDS.ADMIN_ANNOUNCEMENTS]: adminFeed,
    [ANNOUNCEMENT_FEEDS.SYSTEM]: systemFeed,
  };

  const notificationsFeed = feeds[activeFeed];

  const getDayLabel = (createdAt: string) => {
    const date = new Date(createdAt);

    if (isToday(date)) return t("notifications.days.today");
    if (isYesterday(date)) return t("notifications.days.yesterday");

    return new Intl.DateTimeFormat(language, { dateStyle: "long" }).format(date);
  };

  const handleRefresh = () => {
    refetchUnreadAnnouncementsCount();
    notificationsFeed.refetch();
  };

  const renderAnnouncements = ({
    announcements,
    hasMore,
    isFetchingMore,
    onLoadMore,
  }: NotificationsFeed) => {
    if (!announcements.length) {
      return (
        <div
          className="rounded-mds-card border border-dashed border-mds-border-strong px-4 py-8 text-center text-sm text-neutral-600"
          data-testid={NOTIFICATIONS_HANDLES.EMPTY_STATE}
        >
          {t("notifications.empty")}
        </div>
      );
    }

    return (
      <div
        className={cn(
          "grid gap-2 pr-1",
          isPageVariant ? "overflow-visible" : "max-h-[430px] overflow-y-auto",
        )}
      >
        {announcements.map((announcement, index) => {
          const day = getDayLabel(announcement.createdAt);
          const previousAnnouncement = announcements[index - 1];
          const isFirstOfDay =
            !previousAnnouncement || getDayLabel(previousAnnouncement.createdAt) !== day;

          return (
            <Fragment key={announcement.id}>
              {isPageVariant && isFirstOfDay && (
                <h2 className="mt-mds-16 font-mds-display text-xs font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-muted first:mt-0">
                  {day}
                </h2>
              )}
              <NotificationAnnouncementItem
                announcement={announcement}
                canDelete={canDeleteAnnouncements}
                highlightUnread={!isPageVariant}
              />
            </Fragment>
          );
        })}
        {hasMore && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1 h-9 justify-center"
            disabled={isFetchingMore}
            onClick={() => onLoadMore()}
            data-testid={NOTIFICATIONS_HANDLES.LOAD_MORE_BUTTON}
          >
            {isFetchingMore
              ? t("notifications.actions.loadingMore")
              : t("notifications.actions.loadMore")}
          </Button>
        )}
      </div>
    );
  };

  const headerActions = (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 text-neutral-600"
        onClick={handleRefresh}
        data-testid={NOTIFICATIONS_HANDLES.REFRESH_BUTTON}
      >
        <RefreshCw className="size-5" aria-hidden />
        <span className="sr-only">{t("notifications.actions.refresh")}</span>
      </Button>
      {isPageVariant && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 flex items-center gap-2"
          disabled={!unreadCount || isMarkingAllRead}
          onClick={() => markAllAsRead()}
          data-testid={NOTIFICATIONS_HANDLES.MARK_ALL_READ_BUTTON}
        >
          <CheckCheck className="size-4" aria-hidden />
          {t("notifications.actions.markAllRead")}
        </Button>
      )}
      {canCreateAnnouncements && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-neutral-600"
          onClick={() => setIsCreateDialogOpen(true)}
          data-testid={NOTIFICATIONS_HANDLES.CREATE_BUTTON}
        >
          <Plus className="size-5" aria-hidden />
          <span className="sr-only">{t("notifications.actions.create")}</span>
        </Button>
      )}
    </>
  );

  return (
    <TooltipProvider>
      <section className={cn("space-y-4", className)} data-testid={NOTIFICATIONS_HANDLES.POPOVER}>
        {isPageVariant ? (
          <PageHeader
            title={t("notifications.title")}
            description={t("pageDescriptions.notifications")}
            actions={headerActions}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-mds-text">{t("notifications.title")}</h2>
            <div className="flex items-center gap-1">{headerActions}</div>
          </div>
        )}

        <Tabs
          value={activeFeed}
          onValueChange={(value) => setActiveFeed(value as AnnouncementFeed)}
          className="space-y-4"
        >
          <TabsList className={tabNavListClassName}>
            {[
              {
                value: ANNOUNCEMENT_FEEDS.ALL,
                label: t("notifications.tabs.all"),
                count: allFeed.count,
                testId: NOTIFICATIONS_HANDLES.TAB_ALL,
              },
              {
                value: ANNOUNCEMENT_FEEDS.ADMIN_ANNOUNCEMENTS,
                label: t("notifications.tabs.adminAnnouncements"),
                count: adminFeed.count,
                testId: NOTIFICATIONS_HANDLES.TAB_ADMIN_ANNOUNCEMENTS,
              },
              {
                value: ANNOUNCEMENT_FEEDS.SYSTEM,
                label: t("notifications.tabs.system"),
                count: systemFeed.count,
                testId: NOTIFICATIONS_HANDLES.TAB_SYSTEM,
              },
            ].map(({ value, label, count, testId }) => (
              <TabsTrigger
                key={value}
                value={value}
                data-testid={testId}
                className={cn(tabNavTriggerClassName, { "text-xs": !isPageVariant })}
              >
                {label} ({count})
              </TabsTrigger>
            ))}
          </TabsList>

          {renderAnnouncements({ ...notificationsFeed })}
        </Tabs>

        {!isPageVariant && (
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="link"
              className="h-auto gap-1.5 p-0 text-neutral-950"
              disabled={!unreadCount || isMarkingAllRead}
              onClick={() => markAllAsRead()}
              data-testid={NOTIFICATIONS_HANDLES.MARK_ALL_READ_BUTTON}
            >
              <CheckCheck className="size-4" aria-hidden />
              {t("notifications.actions.markAllRead")}
            </Button>
            <PopoverClose asChild>
              <Link
                to="/notifications"
                prefetch="render"
                className={buttonVariants({ variant: "link", className: "h-auto p-0 body-sm-md" })}
                data-testid={NOTIFICATIONS_HANDLES.CENTER_LINK}
              >
                {t("notifications.actions.goToNotificationCenter")}
              </Link>
            </PopoverClose>
          </div>
        )}

        <CreateAnnouncementDialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen} />
      </section>
    </TooltipProvider>
  );
}
