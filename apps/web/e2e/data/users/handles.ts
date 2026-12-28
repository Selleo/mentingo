import type { SupportedLanguages } from "@repo/shared";

export const PEOPLE_VIEW_SWITCH_HANDLES = {
  SWITCH: "people-view-switch",
  option: (view: "users" | "groups") => `people-view-switch-${view}`,
} as const;

export const USERS_PAGE_HANDLES = {
  PAGE: "users-page",
  HEADING: "users-page-heading",
  CREATE_BUTTON: "users-page-create-button",
  IMPORT_BUTTON: "users-page-import-button",
  PERMISSIONS_MATRIX_BUTTON: "users-page-permissions-matrix-button",
  BULK_EDIT_TRIGGER: "users-page-bulk-edit-trigger",
  BULK_EDIT_ROLE_ACTION: "users-page-bulk-edit-role-action",
  BULK_EDIT_GROUP_ACTION: "users-page-bulk-edit-group-action",
  BULK_EDIT_PASSWORD_EMAIL_ACTION: "users-page-bulk-edit-password-email-action",
  BULK_EDIT_ARCHIVE_ACTION: "users-page-bulk-edit-archive-action",
  BULK_EDIT_DELETE_ACTION: "users-page-bulk-edit-delete-action",
  SEARCH_INPUT: "users-page-search-input",
  ROLE_FILTER: "users-page-role-filter",
  roleFilterOption: (roleSlug: string) => `users-page-role-filter-option-${roleSlug}`,
  STATUS_FILTER: "users-page-status-filter",
  statusFilterOption: (status: "all" | "active" | "archived") =>
    `users-page-status-filter-option-${status}`,
  GROUPS_FILTER: "users-page-groups-filter",
  groupFilterOption: (groupId: string) => `users-page-groups-filter-option-${groupId}`,
  CLEAR_FILTERS_BUTTON: "users-page-clear-filters-button",
  activeFilterPill: (filter: string) => `users-page-active-filter-${filter}`,
  removeFilterButton: (filter: string) => `users-page-remove-filter-${filter}`,
  SELECTED_COUNT: "users-page-selected-count",
  EMPTY_STATE: "users-page-empty-state",
  SELECT_ALL_CHECKBOX: "users-page-select-all-checkbox",
  TABLE: "users-page-table",
  TABLE_BODY: "users-page-table-body",
  ROW_PREFIX: "users-page-table-row-",
  row: (userId: string) => `users-page-table-row-${userId}`,
  ROW_CHECKBOX_PREFIX: "users-page-table-checkbox-",
  rowCheckbox: (userId: string) => `users-page-table-checkbox-${userId}`,
  SORT_FIRST_NAME: "users-page-sort-first-name",
  SORT_LAST_NAME: "users-page-sort-last-name",
  SORT_EMAIL: "users-page-sort-email",
  SORT_CREATED_AT: "users-page-sort-created-at",
  PAGINATION_PREVIOUS: "users-page-pagination-previous",
  PAGINATION_NEXT: "users-page-pagination-next",
  PAGINATION_ITEMS_PER_PAGE: "users-page-pagination-items-per-page",
  paginationPage: (page: number) => `users-page-pagination-page-${page}`,
} as const;

export const CREATE_USER_PAGE_HANDLES = {
  PAGE: "create-user-page",
  FIRST_NAME_INPUT: "create-user-first-name-input",
  LAST_NAME_INPUT: "create-user-last-name-input",
  EMAIL_INPUT: "create-user-email-input",
  ROLE_SELECT: "create-user-role-select",
  roleOption: (roleSlug: string) => `create-user-role-option-${roleSlug}`,
  MANAGED_GROUPS_SELECT: "create-user-managed-groups-select",
  managedGroupOption: (groupId: string) => `create-user-managed-group-option-${groupId}`,
  LANGUAGE_SELECT: "create-user-language-select",
  languageOption: (language: SupportedLanguages) => `create-user-language-option-${language}`,
  SUBMIT_BUTTON: "create-user-submit-button",
} as const;

export const USER_PAGE_HANDLES = {
  ROLES_OVERRIDDEN_NOTICE: "user-page-roles-overridden-notice",
  RESTORE_DIRECTORY_ROLES_BUTTON: "user-page-restore-directory-roles-button",
  PAGE: "user-page",
  INFORMATION_TAB: "user-page-information-tab",
  PERMISSIONS_TAB: "user-page-permissions-tab",
  STATUS_BADGE: "user-page-status-badge",
  FIRST_NAME_INPUT: "user-page-first-name-input",
  LAST_NAME_INPUT: "user-page-last-name-input",
  EMAIL_INPUT: "user-page-email-input",
  ROLE_SELECT: "user-page-role-select",
  roleOption: (roleSlug: string) => `user-page-role-option-${roleSlug}`,
  MANAGED_GROUPS_SELECT: "user-page-managed-groups-select",
  managedGroupOption: (groupId: string) => `user-page-managed-group-option-${groupId}`,
  GROUPS_SELECT: "user-page-groups-select",
  groupOption: (groupId: string) => `user-page-group-option-${groupId}`,
  ARCHIVED_CHECKBOX: "user-page-archived-checkbox",
  PASSWORD_EMAIL_BUTTON: "user-page-password-email-button",
  SAVE_BUTTON: "user-page-save-button",
} as const;

export const USER_BULK_EDIT_MODAL_HANDLES = {
  DIALOG: "user-bulk-edit-dialog",
  ROLE_SELECT: "user-bulk-edit-role-select",
  roleOption: (roleSlug: string) => `user-bulk-edit-role-option-${roleSlug}`,
  GROUPS_SELECT: "user-bulk-edit-groups-select",
  groupOption: (groupId: string) => `user-bulk-edit-group-option-${groupId}`,
  SUBMIT_BUTTON: "user-bulk-edit-submit-button",
  CONFIRMATION_DIALOG: "user-bulk-edit-confirmation-dialog",
  CONFIRMATION_CANCEL_BUTTON: "user-bulk-edit-confirmation-cancel-button",
  CONFIRMATION_CONTINUE_BUTTON: "user-bulk-edit-confirmation-continue-button",
} as const;

export const USERS_IMPORT_MODAL_HANDLES = {
  ROOT: "users-import-modal-root",
  UPLOAD: "users-import-modal-upload",
  FILE_INPUT: "users-import-modal-file-input",
  SAMPLE_DOWNLOAD: "users-import-modal-sample-download",
  SUBMIT: "users-import-modal-submit",
  RESULT: "users-import-modal-result",
  RESULT_IMPORTED_TAB: "users-import-modal-result-imported-tab",
  RESULT_SKIPPED_TAB: "users-import-modal-result-skipped-tab",
  RESULT_CLOSE: "users-import-modal-result-close",
  resultEmail: (email: string) => `users-import-modal-result-email-${email}`,
} as const;

export const PROFILE_PAGE_HANDLES = {
  USERNAME: "username",
} as const;
