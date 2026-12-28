import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";

interface UserAvatarProps {
  userName: string;
  profilePictureUrl?: string | null;
  className?: string;
}

const getInitials = (userName: string) => {
  const words = userName.trim().split(/\s+/).filter(Boolean);
  const [firstWord = "", lastWord = ""] = words.length > 1 ? [words[0], words.at(-1)] : words;

  return `${firstWord.charAt(0)}${lastWord.charAt(0)}`.toUpperCase();
};

export const UserAvatar = ({ userName, profilePictureUrl, className }: UserAvatarProps) => {
  const { t } = useTranslation();
  const label = t("a11y.avatarFor", { name: userName });

  return (
    <Avatar className={cn("[container-type:inline-size]", className)}>
      {profilePictureUrl && (
        <AvatarImage
          src={profilePictureUrl}
          alt={label}
          className="block size-full max-h-full max-w-full object-cover"
        />
      )}
      <AvatarFallback
        role="img"
        aria-label={label}
        className="bg-primary-200 font-mds-display text-[length:38cqw] font-semibold leading-none text-primary-800"
      >
        {getInitials(userName)}
      </AvatarFallback>
    </Avatar>
  );
};
