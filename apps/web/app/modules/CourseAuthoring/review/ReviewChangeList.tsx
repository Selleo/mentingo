import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import { CURRICULUM_HANDLES } from "../../../../e2e/data/curriculum/handles";

import { REVIEW_CHANGE_KIND, REVIEW_NODE_TYPE } from "./curriculumReview.constants";
import { ReviewKindBadge, ReviewSelectionLabel } from "./ReviewChangeBadge";
import { nodeDecision } from "./reviewDecisions";

import type { CurriculumReviewModel, ReviewNode } from "./curriculumReview.types";
import type { StagedDecisions } from "./reviewDecisions";

type Props = {
  model: CurriculumReviewModel;
  decisions: StagedDecisions;
  selectedKey: string | null;
  onSelect: (key: string) => void;
};

const cardId = (node: ReviewNode) => {
  if (node.nodeType === REVIEW_NODE_TYPE.LESSON) return CURRICULUM_HANDLES.lessonCard(node.id);
  if (node.nodeType === REVIEW_NODE_TYPE.CHAPTER) return CURRICULUM_HANDLES.chapterCard(node.id);
  return "course-authoring-review-course";
};

export const ReviewChangeList = ({ model, decisions, selectedKey, onSelect }: Props) => {
  const { t } = useTranslation();
  const chapterNames = new Map(model.chapters.map((chapter) => [chapter.id, chapter.title]));

  return (
    <ol
      className="divide-y divide-mds-border-quiet overflow-hidden rounded-lg border border-mds-border bg-mds-bg-surface"
      data-testid="course-authoring-review-tree"
    >
      {model.changes.map(({ key, node }) => {
        const decision = nodeDecision(node.proposalIds, decisions);
        const chapterName =
          node.nodeType === REVIEW_NODE_TYPE.LESSON ? chapterNames.get(node.chapterId) : null;
        return (
          <li key={key}>
            <button
              type="button"
              data-testid={cardId(node)}
              aria-current={key === selectedKey}
              onClick={() => onSelect(key)}
              className={cn(
                "flex w-full items-center gap-3 border-l-2 px-4 py-3 text-left",
                key === selectedKey
                  ? "border-primary-600 bg-primary-50"
                  : "border-transparent hover:bg-mds-bg-subtle",
              )}
            >
              <span className="min-w-0 flex-1 break-words">
                {chapterName && (
                  <span className="details block truncate text-mds-text-secondary">
                    {chapterName}
                  </span>
                )}
                <span className="body-sm-md text-mds-text">
                  {node.nodeType === REVIEW_NODE_TYPE.COURSE
                    ? t("courseAuthoring.reviewMode.courseDetails")
                    : node.title}
                </span>
                <ReviewSelectionLabel decision={decision} />
              </span>
              {node.kind !== REVIEW_CHANGE_KIND.UNCHANGED && <ReviewKindBadge kind={node.kind} />}
            </button>
          </li>
        );
      })}
    </ol>
  );
};
