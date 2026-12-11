export const RESOURCE_REQUESTERS = {
  VISITOR: "an anonymous visitor",
  STUDENT: "a student",
  OTHER_CREATOR: "a content creator who is not the author",
  AUTHOR: "the authoring content creator",
  ADMIN: "an admin",
} as const;

export type ResourceRequester = (typeof RESOURCE_REQUESTERS)[keyof typeof RESOURCE_REQUESTERS];

export const RESOURCE_OWNERS = {
  PUBLIC_PUBLISHED_ARTICLE: "a public published article",
  PRIVATE_PUBLISHED_ARTICLE: "a private published article",
  DRAFT_ARTICLE: "a draft",
  NO_ARTICLE: "no article",
} as const;

export type ResourceOwner = (typeof RESOURCE_OWNERS)[keyof typeof RESOURCE_OWNERS];

export const RESOURCE_ACCESS_OUTCOMES = {
  STREAMED: "streams the file",
  NOT_FOUND: "answers not found",
} as const;

export type ResourceAccessOutcome =
  (typeof RESOURCE_ACCESS_OUTCOMES)[keyof typeof RESOURCE_ACCESS_OUTCOMES];

export const RESOURCE_ACCESS_CASES: {
  requester: ResourceRequester;
  owner: ResourceOwner;
  outcome: ResourceAccessOutcome;
}[] = [
  {
    requester: RESOURCE_REQUESTERS.VISITOR,
    owner: RESOURCE_OWNERS.PUBLIC_PUBLISHED_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.VISITOR,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.VISITOR,
    owner: RESOURCE_OWNERS.DRAFT_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.VISITOR,
    owner: RESOURCE_OWNERS.NO_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.STUDENT,
    owner: RESOURCE_OWNERS.PUBLIC_PUBLISHED_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.STUDENT,
    owner: RESOURCE_OWNERS.DRAFT_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.STUDENT,
    owner: RESOURCE_OWNERS.NO_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.OTHER_CREATOR,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.AUTHOR,
    owner: RESOURCE_OWNERS.DRAFT_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.ADMIN,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.ADMIN,
    owner: RESOURCE_OWNERS.DRAFT_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.ADMIN,
    owner: RESOURCE_OWNERS.NO_ARTICLE,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
];

export const COVER_REJECTION_CASES = [
  { cover: "a language the article does not have", fieldName: "cover.pl" },
  { cover: "an unsupported language", fieldName: "cover.xx" },
  { cover: "no language", fieldName: "cover" },
] as const;
