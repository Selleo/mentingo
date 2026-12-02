import { SYSTEM_ROLE_SLUGS } from "@repo/shared";

export const LISTED_USERS = {
  ADMIN: {
    firstName: "Alice",
    lastName: "Zimmer",
    email: "c-admin@listing.test",
    roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
    archived: false,
    createdAt: "2026-01-02T00:00:00.000Z",
  },
  CREATOR: {
    firstName: "Bruno",
    lastName: "Young",
    email: "a-creator@listing.test",
    roleSlug: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
    archived: false,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  STUDENT_IN_BOTH_GROUPS: {
    firstName: "Celine",
    lastName: "Xavier",
    email: "e-learner@listing.test",
    roleSlug: SYSTEM_ROLE_SLUGS.STUDENT,
    archived: false,
    createdAt: "2026-01-04T00:00:00.000Z",
  },
  STUDENT_IN_ONE_GROUP: {
    firstName: "Dmitri",
    lastName: "Walsh",
    email: "b-learner@example.org",
    roleSlug: SYSTEM_ROLE_SLUGS.STUDENT,
    archived: false,
    createdAt: "2026-01-05T00:00:00.000Z",
  },
  ARCHIVED_STUDENT: {
    firstName: "Elena",
    lastName: "Vance",
    email: "d-learner@listing.test",
    roleSlug: SYSTEM_ROLE_SLUGS.STUDENT,
    archived: true,
    createdAt: "2026-01-03T00:00:00.000Z",
  },
} as const;

export type ListedUserKey = keyof typeof LISTED_USERS;

export const DELETED_USER = {
  firstName: "Felix",
  lastName: "Unger",
  email: "f-deleted@listing.test",
  roleSlug: SYSTEM_ROLE_SLUGS.STUDENT,
  archived: false,
  createdAt: "2026-01-06T00:00:00.000Z",
} as const;

export const LISTING_GROUPS = {
  NORTH: { name: "North", members: ["STUDENT_IN_BOTH_GROUPS", "STUDENT_IN_ONE_GROUP"] },
  SOUTH: { name: "South", members: ["STUDENT_IN_BOTH_GROUPS"] },
} as const satisfies Record<string, { name: string; members: ListedUserKey[] }>;

export type ListingGroupKey = keyof typeof LISTING_GROUPS;

const ALL_LISTED_USERS_BY_FIRST_NAME: ListedUserKey[] = [
  "ADMIN",
  "CREATOR",
  "STUDENT_IN_BOTH_GROUPS",
  "STUDENT_IN_ONE_GROUP",
  "ARCHIVED_STUDENT",
];

export const USER_FILTER_CASES: {
  description: string;
  query: { keyword?: string; roleSlug?: string; archived?: string };
  groupKeys?: ListingGroupKey[];
  expectedUsers: ListedUserKey[];
}[] = [
  {
    description: "every user that is not deleted when no filter is given",
    query: {},
    expectedUsers: ALL_LISTED_USERS_BY_FIRST_NAME,
  },
  {
    description: "users whose first name matches the keyword in any letter case",
    query: { keyword: "CELI" },
    expectedUsers: ["STUDENT_IN_BOTH_GROUPS"],
  },
  {
    description: "users whose last name matches the keyword",
    query: { keyword: "vance" },
    expectedUsers: ["ARCHIVED_STUDENT"],
  },
  {
    description: "users whose email matches the keyword",
    query: { keyword: "example.org" },
    expectedUsers: ["STUDENT_IN_ONE_GROUP"],
  },
  {
    description: "users holding the requested role",
    query: { roleSlug: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR },
    expectedUsers: ["CREATOR"],
  },
  {
    description: "only archived users when archived is true",
    query: { archived: "true" },
    expectedUsers: ["ARCHIVED_STUDENT"],
  },
  {
    description: "only active users when archived is false",
    query: { archived: "false" },
    expectedUsers: ["ADMIN", "CREATOR", "STUDENT_IN_BOTH_GROUPS", "STUDENT_IN_ONE_GROUP"],
  },
  {
    description: "only users belonging to every requested group",
    query: {},
    groupKeys: ["NORTH", "SOUTH"],
    expectedUsers: ["STUDENT_IN_BOTH_GROUPS"],
  },
];

export const USER_SORT_CASES: { sort: string; expectedUsers: ListedUserKey[] }[] = [
  { sort: "firstName", expectedUsers: ALL_LISTED_USERS_BY_FIRST_NAME },
  { sort: "-firstName", expectedUsers: [...ALL_LISTED_USERS_BY_FIRST_NAME].reverse() },
  {
    sort: "lastName",
    expectedUsers: [
      "ARCHIVED_STUDENT",
      "STUDENT_IN_ONE_GROUP",
      "STUDENT_IN_BOTH_GROUPS",
      "CREATOR",
      "ADMIN",
    ],
  },
  {
    sort: "email",
    expectedUsers: [
      "CREATOR",
      "STUDENT_IN_ONE_GROUP",
      "ADMIN",
      "ARCHIVED_STUDENT",
      "STUDENT_IN_BOTH_GROUPS",
    ],
  },
  {
    sort: "-createdAt",
    expectedUsers: [
      "STUDENT_IN_ONE_GROUP",
      "STUDENT_IN_BOTH_GROUPS",
      "ARCHIVED_STUDENT",
      "ADMIN",
      "CREATOR",
    ],
  },
];

export const ROLE_LISTING_CASES = [
  {
    liveTraining: "disabled",
    liveTrainingEnabled: false,
    expectedRoleSlugs: [
      SYSTEM_ROLE_SLUGS.ADMIN,
      SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
      SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
      SYSTEM_ROLE_SLUGS.REVIEWER,
      SYSTEM_ROLE_SLUGS.STUDENT,
    ],
  },
  {
    liveTraining: "enabled",
    liveTrainingEnabled: true,
    expectedRoleSlugs: [
      SYSTEM_ROLE_SLUGS.ADMIN,
      SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
      SYSTEM_ROLE_SLUGS.TRAINER,
      SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
      SYSTEM_ROLE_SLUGS.REVIEWER,
      SYSTEM_ROLE_SLUGS.STUDENT,
    ],
  },
];
