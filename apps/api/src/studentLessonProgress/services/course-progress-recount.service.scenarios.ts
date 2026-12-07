export const RECOUNTED_COURSE_ID = "1b8c6a52-36c1-4c5e-9d8e-3a3f4b1f0c01";

export const REMOVED_CHAPTER_ID = "6ad1bf07-8b16-4103-82d3-8f8e906e5106";

export const LEARNER_IDS = {
  FIRST: "2c9d7b63-47d2-4d6f-8e9f-4b4a5c2a1d02",
  FAILING: "3dae8c74-58e3-4e70-9fa0-5c5b6d3b2e03",
  LAST: "4ebf9d85-69f4-4f81-a0b1-6d6c7e4c3f04",
} as const;

export const CONTENT_REMOVER_ID = "7ad2c0a7-8b16-4203-92d3-9f8e906e5107";

export const RECOUNTED_COURSE_LANGUAGE = "pl";

export const CONTENT_REMOVER = {
  userId: CONTENT_REMOVER_ID,
  email: "admin@example.com",
  roleSlugs: ["admin"],
  permissions: [],
  tenantId: "5fc0ae96-7a05-4092-b1c2-7e7d8f5d4005",
};

export const LEARNER = {
  userId: LEARNER_IDS.FIRST,
  email: "learner@example.com",
  roleSlugs: [],
  permissions: [],
  tenantId: "5fc0ae96-7a05-4092-b1c2-7e7d8f5d4005",
};
