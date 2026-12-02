import type { NEWS_ADJACENT_DIRECTIONS, NEWS_SORT_COLUMNS } from "./constants";
import type { EditableResourceVisibility, NewsStatus, SupportedLanguages } from "@repo/shared";
import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { NewsUpdateAction } from "src/events";
import type { LocalizedResourceForEntity } from "src/file/types/resource.types";
import type { news, resources } from "src/storage/schema";

export type StoredNewsResource = LocalizedResourceForEntity;

export type NewsRecord = InferSelectModel<typeof news>;

export type NewsUpdateValues = Partial<
  Pick<
    InferInsertModel<typeof news>,
    | "title"
    | "summary"
    | "content"
    | "status"
    | "publishedAt"
    | "isPublic"
    | "availableLocales"
    | "archived"
  >
>;

export type NewsSortColumn = (typeof NEWS_SORT_COLUMNS)[keyof typeof NEWS_SORT_COLUMNS];

export type NewsAdjacentDirection =
  (typeof NEWS_ADJACENT_DIRECTIONS)[keyof typeof NEWS_ADJACENT_DIRECTIONS];

/** Which news rows a query may return; every filter excludes archived news. */
export type NewsVisibilityFilter = {
  status?: NewsStatus;
  locale?: SupportedLanguages;
  publicOnly?: boolean;
  authorId?: UUIDType;
  publishedOrAuthoredBy?: UUIDType;
  excludedId?: UUIDType;
};

export type NewsPagination = {
  page: number;
  perPage: number;
  offset: number;
};

export type NewsListQuery = {
  language: SupportedLanguages;
  useBaseLanguageFallback: boolean;
  filter: NewsVisibilityFilter;
  sortBy: NewsSortColumn;
  pagination: NewsPagination;
};

export type NewsCoverRecord = Pick<
  InferSelectModel<typeof resources>,
  "id" | "reference" | "contentType" | "title" | "description" | "metadata"
> & { newsId: UUIDType };

export type NewsResourceRecord = InferSelectModel<typeof resources> & {
  entityId: UUIDType | null;
  entityType: string | null;
};

export type UploadNewsFileInput = {
  newsId: UUIDType;
  file: Express.Multer.File;
  language: SupportedLanguages;
  title: string;
  description: string;
  visibility: EditableResourceVisibility;
  currentUser: CurrentUserType;
};

export type CoverFiles = Partial<Record<SupportedLanguages, Express.Multer.File>>;

export type PublishNewsUpdateInput = {
  previousNews: NewsRecord;
  language: SupportedLanguages;
  action: NewsUpdateAction;
  actor: CurrentUserType;
  transaction: DatabasePg;
};
