import { Skeleton } from "~/components/ui/skeleton";

type ModernCourseRowSkeletonProps = {
  title?: string;
  courseCount?: number;
};

const ModernCourseRowSkeleton = ({ title, courseCount = 5 }: ModernCourseRowSkeletonProps) => (
  <section className="flex flex-col gap-y-mds-12">
    {title ? (
      <h2 className="h3 px-4 md:px-8">{title}</h2>
    ) : (
      <Skeleton className="mx-4 h-8 w-48 md:mx-8" />
    )}
    <div className="flex gap-4 overflow-hidden px-4 md:px-8">
      {Array.from({ length: courseCount }).map((_, index) => (
        <Skeleton
          key={index}
          className="aspect-video w-[320px] shrink-0 rounded-mds-field md:w-[360px]"
        />
      ))}
    </div>
  </section>
);

export default ModernCourseRowSkeleton;
