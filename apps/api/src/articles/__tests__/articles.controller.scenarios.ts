export const FEATURE_GUARDED_ENDPOINTS = {
  DRAFTS: "the drafts list",
  ADD_LANGUAGE: "adding a language",
  PREVIEW: "the preview",
  UPLOAD: "uploading a file",
} as const;

export type FeatureGuardedEndpoint =
  (typeof FEATURE_GUARDED_ENDPOINTS)[keyof typeof FEATURE_GUARDED_ENDPOINTS];

export const FEATURE_GUARDED_ENDPOINT_CASES = Object.values(FEATURE_GUARDED_ENDPOINTS).map(
  (endpoint) => ({ endpoint }),
);
