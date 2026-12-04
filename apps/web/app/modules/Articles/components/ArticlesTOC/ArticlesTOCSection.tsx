import { PERMISSIONS } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { Icon } from "~/components/Icon";
import { navigationItemClassName } from "~/components/Navigation/navigationStyles";
import { Button } from "~/components/ui/button";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";

import { ARTICLES_TOC_HANDLES } from "../../../../../e2e/data/articles/handles";

// Article links follow the app sidebar items: normal-case text that can wrap onto several lines.
const articleItemClassName =
  "h-auto justify-start gap-x-mds-8 px-mds-12 py-mds-8 normal-case tracking-normal";

type Article = { id: string; title: string };
type Section = { id: string; title: string; articles: Article[] };

type ArticlesTOCSectionProps = {
  section: Section;
  isOpen: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCreateArticle: () => void;
  activeArticleId?: string;
  onNavigate: (articleId: string) => void;
};

export function ArticlesTOCSection({
  section,
  isOpen,
  onToggle,
  onEdit,
  onDelete,
  onCreateArticle,
  activeArticleId,
  onNavigate,
}: ArticlesTOCSectionProps) {
  const { t } = useTranslation();
  const { hasAccess: canManageArticles } = usePermissions({
    required: [PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN],
  });

  return (
    <div className="py-0.5" data-testid={ARTICLES_TOC_HANDLES.section(section.id)}>
      <div className="group flex w-full items-center gap-1 overflow-hidden rounded-md px-1 py-0.5 text-neutral-700 transition-colors hover:bg-primary-50 hover:text-primary-700">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onToggle}
          className="h-auto flex-1 justify-between overflow-hidden px-2 py-1.5 font-mds-text text-mds-body-sm font-bold normal-case tracking-normal hover:bg-transparent"
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <Icon
              name="ChevronRight"
              className={cn(
                "size-3.5 shrink-0 text-neutral-500 transition-transform duration-200",
                isOpen && "rotate-90 text-primary-700",
              )}
            />
            <span className="truncate text-left">{section.title}</span>
          </div>

          <span
            className={cn(
              "text-xs leading-4 text-neutral-500 transition-colors group-hover:text-primary-700",
              isOpen && "text-primary-700",
            )}
          >
            {section.articles.length}
          </span>
        </Button>

        {canManageArticles && (
          <div className="flex shrink-0 items-center gap-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 text-neutral-500 hover:bg-white/50 hover:text-primary-700"
              aria-label={t("a11y.editSection")}
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
            >
              <Icon name="Edit" className="size-4" />
            </Button>
            <Button
              data-testid={ARTICLES_TOC_HANDLES.deleteSection(section.id)}
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 text-neutral-500 hover:bg-destructive/10 hover:text-destructive"
              aria-label={t("a11y.deleteSection")}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
            >
              <Icon name="TrashIcon" className="size-4" />
            </Button>
          </div>
        )}
      </div>

      {isOpen && (
        <div className="flex flex-col gap-1 pl-6 pt-0.5">
          {section.articles.map((article) => {
            const isActive = article.id === activeArticleId;
            return (
              <div key={article.id}>
                <Button
                  data-testid={ARTICLES_TOC_HANDLES.article(article.id)}
                  type="button"
                  variant="ghost"
                  className={cn(
                    navigationItemClassName({ isActive }),
                    articleItemClassName,
                    "items-start text-left",
                  )}
                  onClick={() => onNavigate(article.id)}
                >
                  <Icon
                    name="Article"
                    className={cn("mt-0.5 size-4 shrink-0", { "text-primary-500": isActive })}
                  />
                  <span className="whitespace-normal break-words">{article.title}</span>
                </Button>
              </div>
            );
          })}
          {canManageArticles && (
            <Button
              data-testid={ARTICLES_TOC_HANDLES.CREATE_ARTICLE_ACTION}
              type="button"
              variant="ghost"
              className="h-auto w-full justify-start gap-2 rounded-md px-2 py-2 text-neutral-600 hover:bg-primary-50 hover:text-primary-700"
              onClick={onCreateArticle}
            >
              <Icon name="Plus" className="size-4" />
              {t("adminArticleView.toc.actions.newArticle")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
