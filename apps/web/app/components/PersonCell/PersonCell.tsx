import { UserAvatar } from "~/components/UserProfile/UserAvatar";

type PersonCellProps = {
  name: string;
  email?: string | null;
  profilePictureUrl?: string | null;
};

/** A person in a table or list: avatar with the name over the email address. */
export function PersonCell({ name, email, profilePictureUrl }: PersonCellProps) {
  return (
    <div className="flex min-w-0 items-center gap-mds-12">
      <UserAvatar
        userName={name}
        profilePictureUrl={profilePictureUrl}
        className="size-8 shrink-0"
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-bold leading-snug text-mds-text">{name}</p>
        {email && <p className="truncate text-xs leading-snug text-mds-text-muted">{email}</p>}
      </div>
    </div>
  );
}
