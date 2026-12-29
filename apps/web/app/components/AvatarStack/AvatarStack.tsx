import { UserAvatar } from "~/components/UserProfile/UserAvatar";

type AvatarStackProps = {
  people: { id: string; name: string; profilePictureUrl?: string | null }[];
  maxVisible?: number;
};

/** Overlapping avatars of the first people, with a count of the rest. */
export function AvatarStack({ people, maxVisible = 4 }: AvatarStackProps) {
  const hiddenCount = people.length - maxVisible;

  return (
    <div className="flex items-center">
      {people.slice(0, maxVisible).map(({ id, name, profilePictureUrl }) => (
        <UserAvatar
          key={id}
          userName={name}
          profilePictureUrl={profilePictureUrl}
          className="-ml-2 size-8 border-2 border-mds-bg-surface first:ml-0"
        />
      ))}
      {hiddenCount > 0 && (
        <span className="-ml-2 inline-flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-mds-bg-surface bg-primary-100 px-1.5 text-xs font-semibold text-primary-700">
          +{hiddenCount}
        </span>
      )}
    </div>
  );
}
