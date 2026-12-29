import { Link } from "@remix-run/react";
import { Eye } from "lucide-react";

import { PersonCell } from "~/components/PersonCell/PersonCell";
import { Badge } from "~/components/ui/badge";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { AI_CONVERSATIONS_HANDLES } from "../../../../e2e/data/ai-conversations/handles";

import { AI_CONVERSATIONS_PATH } from "./aiConversations.utils";
import { ConversationStatus } from "./ConversationStatus";
import {
  ExternalConversationSource,
  isExternalConversationSource,
} from "./ExternalConversationSource";

import type { ColumnDef } from "@tanstack/react-table";
import type { TFunction } from "i18next";
import type { GetAdminAiThreadSummariesResponse } from "~/api/generated-api";

export type AiConversationRow = GetAdminAiThreadSummariesResponse["data"][number];

type AiConversationsColumnsOptions = {
  t: TFunction;
  language: string;
  /** Current list filters, kept in each link so Back returns to the same view. */
  search: string;
};

export const getAiConversationPath = (threadId: string, search: string) =>
  `${AI_CONVERSATIONS_PATH}/${threadId}${search}`;

export const getAiConversationsColumns = ({
  t,
  language,
  search,
}: AiConversationsColumnsOptions): ColumnDef<AiConversationRow>[] => [
  {
    accessorKey: "title",
    header: t("aiConversations.conversation"),
    cell: ({ row }) => (
      <div className="min-w-48 max-w-md">
        <Link
          to={getAiConversationPath(row.original.id, search)}
          data-testid={AI_CONVERSATIONS_HANDLES.row(row.original.id)}
          className="line-clamp-2 text-sm font-bold leading-snug text-mds-text hover:text-primary-700"
        >
          {row.original.title || t("aiConversations.untitled")}
        </Link>
        {row.original.courseTitle && (
          <p className="mt-mds-4 truncate text-xs text-mds-text-muted">
            {row.original.courseTitle}
          </p>
        )}
      </div>
    ),
  },
  {
    id: "owner",
    header: t("aiConversations.owner"),
    cell: ({ row }) => {
      const { owner, source } = row.original;

      if (isExternalConversationSource(source))
        return <ExternalConversationSource source={source} />;
      if (!owner) return "—";

      return (
        <PersonCell
          name={`${owner.firstName} ${owner.lastName}`.trim()}
          profilePictureUrl={owner.profilePictureUrl}
        />
      );
    },
  },
  {
    accessorKey: "type",
    header: t("aiConversations.type"),
    cell: ({ row }) => (
      <Badge variant="secondary" className="whitespace-nowrap">
        {t(`aiConversations.types.${row.original.type}`)}
      </Badge>
    ),
  },
  {
    accessorKey: "status",
    header: t("aiConversations.status"),
    cell: ({ row }) => <ConversationStatus status={row.original.status} />,
  },
  {
    accessorKey: "lastActivityAt",
    header: t("aiConversations.lastActivity"),
    cell: ({ row }) => (
      <time dateTime={row.original.lastActivityAt} className="whitespace-nowrap">
        {formatLocalizedDate(language, row.original.lastActivityAt)}
      </time>
    ),
  },
  {
    id: "view",
    header: () => <span className="sr-only">{t("aiConversations.view")}</span>,
    cell: () => <Eye className="ml-auto size-5 text-mds-text-muted" aria-hidden />,
  },
];
