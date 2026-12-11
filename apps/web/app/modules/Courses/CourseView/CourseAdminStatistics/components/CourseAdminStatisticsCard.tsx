import { Info } from "~/assets/svgs";
import { Progress } from "~/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

interface CourseAdminStatisticsCardProps {
  "data-testid"?: string;
  title: string;
  statistic: number | string;
  tooltipText: string;
  type?: "number" | "percentage" | "text";
  caption?: string;
  isHighlighted?: boolean;
}

// One cell of the statistics overview strip: label, big value (a percentage gets a small "%"
// and a progress bar) and a short caption underneath.
export function CourseAdminStatisticsCard({
  "data-testid": testId,
  title,
  statistic,
  tooltipText,
  type,
  caption,
  isHighlighted = false,
}: CourseAdminStatisticsCardProps) {
  const isPercentage = type === "percentage";

  return (
    <div
      data-testid={testId}
      className={cn(
        "flex flex-col gap-mds-12 p-mds-24",
        isHighlighted ? "bg-primary-100" : "bg-white",
      )}
    >
      {/* Tight leading so a two-line label reads as one; the info icon sits on its first line. */}
      <div className="flex items-start gap-mds-8">
        <p className="body-base leading-snug text-mds-text-body">{title}</p>
        <Tooltip>
          <TooltipTrigger
            aria-label={tooltipText}
            className="flex h-[1.375em] shrink-0 items-center"
          >
            <Info className="size-4 cursor-pointer text-mds-text-muted" />
          </TooltipTrigger>
          <TooltipContent>
            <p className="body-sm-md">{tooltipText}</p>
          </TooltipContent>
        </Tooltip>
      </div>

      <p className="h3 flex items-baseline text-neutral-950">
        {statistic}
        {isPercentage && <span className="body-base-md ml-1 text-mds-text-muted">%</span>}
      </p>

      <div className="mt-auto flex flex-col gap-mds-8">
        {isPercentage && (
          <Progress
            value={Number(statistic)}
            className={cn("h-1.5", isHighlighted ? "bg-white" : "bg-neutral-200")}
            indicatorClassName={isHighlighted ? "bg-primary-700" : "bg-primary-500"}
          />
        )}
        {caption && <p className="body-sm text-mds-text-muted">{caption}</p>}
      </div>
    </div>
  );
}
