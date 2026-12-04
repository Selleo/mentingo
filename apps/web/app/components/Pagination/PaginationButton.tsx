import { cn } from "~/lib/utils";

import { Button } from "../ui/button";

interface PaginationButtonProps {
  page: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  text?: string | number;
  testId?: string;
}

export const PaginationButton = ({
  page,
  currentPage,
  onPageChange,
  text,
  testId,
}: PaginationButtonProps) => {
  return (
    <Button
      key={page}
      data-testid={testId}
      variant="ghost"
      size="sm"
      // Page numbers are circles, like the selected day in the calendar.
      className={cn(
        "size-9 rounded-full px-0 text-neutral-800 hover:bg-primary-200 hover:text-primary-700",
        {
          "bg-primary-700 text-white hover:bg-primary-600 hover:text-white": currentPage === page,
        },
      )}
      onClick={() => onPageChange(page)}
    >
      {text ?? page}
    </Button>
  );
};
