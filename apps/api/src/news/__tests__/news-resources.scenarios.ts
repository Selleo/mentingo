export const RESOURCE_REQUESTERS = {
  VISITOR: "an anonymous visitor",
  STUDENT: "a student",
  OTHER_CREATOR: "a content creator who is not the author",
  AUTHOR: "the authoring content creator",
  ADMIN: "an admin",
} as const;

export type ResourceRequester = (typeof RESOURCE_REQUESTERS)[keyof typeof RESOURCE_REQUESTERS];

export const RESOURCE_OWNERS = {
  PUBLIC_PUBLISHED_NEWS: "public published news",
  PRIVATE_PUBLISHED_NEWS: "private published news",
  DRAFT_NEWS: "a draft",
  ARCHIVED_NEWS: "archived news",
  NO_NEWS: "no news",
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
    owner: RESOURCE_OWNERS.PUBLIC_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.VISITOR,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.VISITOR,
    owner: RESOURCE_OWNERS.DRAFT_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.VISITOR,
    owner: RESOURCE_OWNERS.NO_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.STUDENT,
    owner: RESOURCE_OWNERS.PUBLIC_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.STUDENT,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.STUDENT,
    owner: RESOURCE_OWNERS.DRAFT_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.OTHER_CREATOR,
    owner: RESOURCE_OWNERS.PUBLIC_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.OTHER_CREATOR,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.OTHER_CREATOR,
    owner: RESOURCE_OWNERS.DRAFT_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.OTHER_CREATOR,
    owner: RESOURCE_OWNERS.NO_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.AUTHOR,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.AUTHOR,
    owner: RESOURCE_OWNERS.DRAFT_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.AUTHOR,
    owner: RESOURCE_OWNERS.ARCHIVED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.ADMIN,
    owner: RESOURCE_OWNERS.PRIVATE_PUBLISHED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.ADMIN,
    owner: RESOURCE_OWNERS.DRAFT_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
  {
    requester: RESOURCE_REQUESTERS.ADMIN,
    owner: RESOURCE_OWNERS.ARCHIVED_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.NOT_FOUND,
  },
  {
    requester: RESOURCE_REQUESTERS.ADMIN,
    owner: RESOURCE_OWNERS.NO_NEWS,
    outcome: RESOURCE_ACCESS_OUTCOMES.STREAMED,
  },
];
