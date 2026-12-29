import type { CourseEnrollment, CourseStatus, SupportedLanguages } from "@repo/shared";

export const COURSE_TAB_VALUES = {
  SETTINGS: "Settings",
  CURRICULUM: "Curriculum",
  PRICING: "Pricing",
  STATUS: "Status",
  ENROLLED: "Enrolled",
  EXPORTS: "Exports",
} as const;

export type CourseTabValue = (typeof COURSE_TAB_VALUES)[keyof typeof COURSE_TAB_VALUES];
export type CourseStatusFilterValue = CourseStatus | "all";

export const COURSES_INLINE_EDIT_HANDLES = {
  FEATURED_COURSE_EDIT: "courses-inline-edit-featured-course",
  FEATURED_COURSE_CLEAR: "courses-inline-edit-featured-course-clear",
  COURSE_PICKER_DIALOG: "courses-inline-edit-course-picker-dialog",
  COURSE_PICKER_LOAD_MORE: "courses-inline-edit-course-picker-load-more",
  COURSE_PICKER_SEARCH: "courses-inline-edit-course-picker-search",
  coursePickerOption: (courseId: string) => `courses-inline-edit-course-picker-option-${courseId}`,
  addCourseButton: (categoryId: string) => `courses-inline-edit-add-course-${categoryId}`,
  ADD_CATEGORY: "courses-inline-edit-add-category",
  ADD_CATEGORY_INPUT: "courses-inline-edit-add-category-input",
  MARKETPLACE_ROW: "courses-inline-edit-marketplace-row",
  MARKETPLACE_BROWSE_ALL: "courses-inline-edit-marketplace-browse-all",
} as const;

export const COURSES_VIEW_TOGGLE_HANDLES = {
  TOGGLE: "courses-view-toggle",
  option: (view: "catalogue" | "table" | "paths") => `courses-view-toggle-${view}`,
} as const;

export const COURSES_PAGE_HANDLES = {
  CATEGORIES_LINK: "courses-page-categories-link",
  PAGE: "courses-page",
  MODERN_VIEW: "courses-page-modern-view",
  LEGACY_VIEW: "courses-page-legacy-view",
  /** Learner course cards carry the course title as their test id. */
  courseCard: (title: string) => title,
  HEADING: "courses-page-heading",
  CREATE_BUTTON: "courses-page-create-button",
  CATALOGUE_CREATE_BUTTON: "courses-catalogue-create-button",
  TITLE_FILTER: "courses-page-title-filter",
  CATEGORY_FILTER: "courses-page-category-filter",
  categoryFilterOption: (categoryTitle: string) => `courses-page-category-option-${categoryTitle}`,
  STATE_FILTER: "courses-page-state-filter",
  stateFilterOption: (state: CourseStatusFilterValue) => `courses-page-state-option-${state}`,
  ARCHIVED_FILTER: "courses-page-archived-filter",
  RESET_FILTERS_BUTTON: "courses-page-reset-filters-button",
  EMPTY_STATE: "courses-page-empty-state",
  SELECTED_COUNT: "courses-page-selected-count",
  activeFilterPill: (filter: string) => `courses-page-active-filter-${filter}`,
  removeFilterButton: (filter: string) => `courses-page-remove-filter-${filter}`,
  PAGINATION_PREVIOUS: "courses-page-pagination-previous",
  PAGINATION_NEXT: "courses-page-pagination-next",
  PAGINATION_ITEMS_PER_PAGE: "courses-page-pagination-items-per-page",
  paginationPage: (page: number) => `courses-page-pagination-page-${page}`,
  archivedFilterOption: (status: "all" | "active" | "archived") =>
    `courses-page-archived-option-${status}`,
  DELETE_SELECTED_BUTTON: "courses-page-delete-selected-button",
  BULK_EDIT_TRIGGER: "courses-page-bulk-edit-trigger",
  rowActionsTrigger: (courseId: string) => `courses-page-row-actions-trigger-${courseId}`,
  BULK_EDIT_CATEGORY_ACTION: "courses-page-bulk-edit-category-action",
  BULK_EDIT_STATUS_ACTION: "courses-page-bulk-edit-status-action",
  BULK_EDIT_ARCHIVE_ACTION: "courses-page-bulk-edit-archive-action",
  BULK_EDIT_RESTORE_ACTION: "courses-page-bulk-edit-restore-action",
  ARCHIVE_DIALOG: "courses-page-archive-dialog",
  ARCHIVE_DIALOG_CANCEL_BUTTON: "courses-page-archive-dialog-cancel-button",
  ARCHIVE_DIALOG_CONFIRM_BUTTON: "courses-page-archive-dialog-confirm-button",
  BULK_EDIT_DELETE_ACTION: "courses-page-bulk-edit-delete-action",
  DUPLICATE_ACTION: "courses-page-duplicate-action",
  CATEGORY_DIALOG: "courses-page-category-dialog",
  CATEGORY_SELECT: "courses-page-category-select",
  categoryOption: (categoryId: string) => `courses-page-category-option-${categoryId}`,
  CATEGORY_DIALOG_CANCEL_BUTTON: "courses-page-category-dialog-cancel-button",
  CATEGORY_DIALOG_CONFIRM_BUTTON: "courses-page-category-dialog-confirm-button",
  DELETE_DIALOG: "courses-page-delete-dialog",
  DELETE_DIALOG_CANCEL_BUTTON: "courses-page-delete-dialog-cancel-button",
  DELETE_DIALOG_CONFIRM_BUTTON: "courses-page-delete-dialog-confirm-button",
  STATUS_DIALOG: "courses-page-status-dialog",
  statusOption: (status: CourseStatus) => `courses-page-status-option-${status}`,
  STATUS_DIALOG_CANCEL_BUTTON: "courses-page-status-dialog-cancel-button",
  STATUS_DIALOG_CONFIRM_BUTTON: "courses-page-status-dialog-confirm-button",
  TABLE: "courses-page-table",
  TABLE_BODY: "courses-page-table-body",
  row: (courseId: string) => `courses-page-table-row-${courseId}`,
  rowCheckbox: (courseId: string) => `courses-page-table-checkbox-${courseId}`,
  rowTypeBadge: (courseId: string) => `courses-page-table-type-badge-${courseId}`,
} as const;

export const CREATE_COURSE_PAGE_HANDLES = {
  PAGE: "create-course-page",
  HEADING: "create-course-page-heading",
  CREATE_WITH_AI_BUTTON: "create-course-with-ai-button",
  TITLE_INPUT: "create-course-title-input",
  CATEGORY_SELECT: "create-course-category-select",
  categoryOption: (categoryTitle: string) => `create-course-category-option-${categoryTitle}`,
  LANGUAGE_SELECT: "create-course-language-select",
  languageOption: (language: SupportedLanguages) => `create-course-language-option-${language}`,
  DESCRIPTION_EDITOR: "create-course-description-editor",
  CANCEL_BUTTON: "create-course-cancel-button",
  SUBMIT_BUTTON: "create-course-submit-button",
} as const;

export const CREATE_SCORM_COURSE_PAGE_HANDLES = {
  PAGE: "create-scorm-course-page",
  HEADING: "create-scorm-course-page-heading",
  PACKAGE_UPLOAD: "create-scorm-course-package-upload",
  PACKAGE_INPUT: "create-scorm-course-package-input",
  PACKAGE_SELECTED_FILE: "create-scorm-course-package-selected-file",
  PACKAGE_REMOVE_BUTTON: "create-scorm-course-package-remove-button",
  PACKAGE_REPLACE_BUTTON: "create-scorm-course-package-replace-button",
  TITLE_INPUT: "create-scorm-course-title-input",
  CATEGORY_SELECT: "create-scorm-course-category-select",
  categoryOption: (categoryTitle: string) => `create-scorm-course-category-option-${categoryTitle}`,
  LANGUAGE_SELECT: "create-scorm-course-language-select",
  languageOption: (language: SupportedLanguages) =>
    `create-scorm-course-language-option-${language}`,
  DESCRIPTION_EDITOR: "create-scorm-course-description-editor",
  THUMBNAIL_INPUT: "create-scorm-course-thumbnail-input",
  CANCEL_BUTTON: "create-scorm-course-cancel-button",
  SUBMIT_BUTTON: "create-scorm-course-submit-button",
} as const;

export const COURSE_TYPE_SELECTOR_HANDLES = {
  PAGE: "course-type-selector-page",
  STANDARD_CARD: "course-type-selector-standard-card",
  SCORM_CARD: "course-type-selector-scorm-card",
  MENTINGO_PACKAGE_CARD: "course-type-selector-mentingo-package-card",
  BACK_BUTTON: "course-type-selector-back-button",
} as const;

export const EDIT_COURSE_PAGE_HANDLES = {
  PAGE: "edit-course-page",
  HEADING: "edit-course-page-heading",
  PREVIEW_BUTTON: "edit-course-preview-button",
  COURSE_TYPE_BADGE: "edit-course-type-badge",
  LANGUAGE_SELECT: "edit-course-language-select",
  LANGUAGE_SELECT_LABEL: "edit-course-language-select-label",
  languageOption: (language: SupportedLanguages) => `edit-course-language-option-${language}`,
  DELETE_LANGUAGE_BUTTON: "edit-course-delete-language-button",
  tab: (tab: CourseTabValue) => `edit-course-tab-${tab}`,
  DUPLICATION_PROCESSING_NOTICE: "edit-course-duplication-processing-notice",
  DUPLICATION_FAILED_NOTICE: "edit-course-duplication-failed-notice",
} as const;

export const COURSE_VERSION_HANDLES = {
  BAR: "course-version-bar",
  LOCKED_CONTENT: "course-version-locked-content",
  DISCARD_DRAFT_BUTTON: "course-version-discard-draft-button",
  DISCARD_DRAFT_CONFIRM_BUTTON: "course-version-discard-draft-confirm-button",
  PUBLISH_BUTTON: "course-version-publish-button",
  PUBLISH_DIALOG: "course-version-publish-dialog",
  PUBLISH_NEW_VERSION_BUTTON: "course-version-publish-new-version-button",
  PUBLISH_WORDING_BUTTON: "course-version-publish-wording-button",
  FORCE_SWITCH_BUTTON: "course-version-force-switch-button",
  FORCE_SWITCH_CONFIRM_BUTTON: "course-version-force-switch-confirm-button",
  LEARNER_BANNER: "course-version-learner-banner",
  LEARNER_SWITCH_BUTTON: "course-version-learner-switch-button",
  VIEWED_VERSION_NOTICE: "course-version-viewed-version-notice",
  BACK_TO_EDITING_BUTTON: "course-version-back-to-editing-button",
  VERSION_SELECT: "course-version-select",
  versionSelectOption: (value: string) => `course-version-select-option-${value}`,
} as const;

export const COURSE_SETTINGS_HANDLES = {
  TITLE_INPUT: "course-settings-title-input",
  CATEGORY_SELECT: "course-settings-category-select",
  categoryOption: (categoryTitle: string) => `course-settings-category-option-${categoryTitle}`,
  DESCRIPTION_EDITOR: "course-settings-description-editor",
  SAVE_BUTTON: "course-settings-save-button",
  ARCHIVE_ACTION_BUTTON: "course-settings-archive-action-button",
  ARCHIVE_CONFIRM_DIALOG: "course-settings-archive-confirm-dialog",
  ARCHIVE_CONFIRM_BUTTON: "course-settings-archive-confirm-button",
  ARCHIVE_CANCEL_BUTTON: "course-settings-archive-cancel-button",
  LESSON_SEQUENCE_SWITCH: "course-settings-lesson-sequence-switch",
  QUIZ_FEEDBACK_SWITCH: "course-settings-quiz-feedback-switch",
  VIDEO_COMPLETION_TRACKING_SWITCH: "course-settings-video-completion-tracking-switch",
  AUDIO_COMPLETION_TRACKING_SWITCH: "course-settings-audio-completion-tracking-switch",
  REPETITION_SWITCH: "course-repetition-switch",
  CERTIFICATE_SWITCH: "course-settings-certificate-switch",
  SETTINGS_CARD: "course-settings-card",
  SETTINGS_CARD_CATEGORY_SELECT: "course-settings-card-category-select",
  SETTINGS_CARD_CERTIFICATE_SWITCH: "course-settings-card-certificate-switch",
  CERTIFICATE_CONFIGURE_BUTTON: "course-settings-card-certificate-configure-button",
  DEADLINE_CONFIGURE_BUTTON: "course-settings-card-deadline-configure-button",
  SETTINGS_CARD_MORE_TOGGLE: "course-settings-card-more-toggle",
  SETTINGS_CARD_STATUS_SELECT: "course-settings-card-status-select",
  SETTINGS_CARD_STATUS_INFO: "course-settings-card-status-info",
  statusOption: (status: CourseStatus) => `course-settings-card-status-option-${status}`,
} as const;

export const COURSE_STATUS_HANDLES = {
  CARD: "course-status-card",
  statusCard: (status: CourseStatus) => `course-status-card-${status}`,
  SAVE_BUTTON: "course-status-save-button",
} as const;

export const COURSE_PRICING_HANDLES = {
  FREE_CARD: "course-pricing-free-card",
  PAID_CARD: "course-pricing-paid-card",
  PRICE_INPUT: "course-pricing-price-input",
  SAVE_BUTTON: "course-pricing-save-button",
} as const;

export const COURSE_LANGUAGE_DIALOG_HANDLES = {
  CREATE_DIALOG: "course-language-create-dialog",
  CREATE_CANCEL_BUTTON: "course-language-create-cancel-button",
  CREATE_CONFIRM_BUTTON: "course-language-create-confirm-button",
  DELETE_DIALOG: "course-language-delete-dialog",
  DELETE_CANCEL_BUTTON: "course-language-delete-cancel-button",
  DELETE_CONFIRM_BUTTON: "course-language-delete-confirm-button",
  GENERATE_DIALOG: "course-language-generate-dialog",
  GENERATE_BUTTON: "course-language-generate-button",
  GENERATE_CANCEL_BUTTON: "course-language-generate-cancel-button",
  GENERATE_CONFIRM_BUTTON: "course-language-generate-confirm-button",
} as const;

export const SCORM_EXPORT_CARD_HANDLES = {
  ROOT: "scorm-export-card",
  EXPORT_BUTTON: "scorm-export-card-export-button",
  WARNING_DIALOG: "scorm-export-warning-dialog",
  WARNING_CANCEL_BUTTON: "scorm-export-warning-cancel-button",
  WARNING_CONFIRM_BUTTON: "scorm-export-warning-confirm-button",
} as const;

export const COURSE_OVERVIEW_HANDLES = {
  HERO: "course-overview-hero",
  HERO_CONTENT: "course-overview-hero-content",
  HERO_TITLE: "course-overview-hero-title",
  HERO_META: "course-overview-hero-meta",
  HERO_PROGRESS: "course-overview-hero-progress",
  LANGUAGE_PANEL: "course-overview-language-panel",
  STUDENT_MODE_BUTTON: "course-overview-student-mode-button",
  SETTINGS_BUTTON: "course-overview-settings-button",
  SETTINGS_BUTTON_LABEL: "course-overview-settings-button-label",
  EDIT_MEDIA_BUTTON: "course-overview-edit-media-button",
  EDIT_MEDIA_BUTTON_LABEL: "course-overview-edit-media-button-label",
  SETTINGS_DRAWER: "course-overview-settings-drawer",
  settingsSection: (section: string) => `course-overview-settings-section-${section}`,
  AUTHOR_CARD: "course-overview-author-card",
  AUTHOR_TRANSFER_BUTTON: "course-overview-author-transfer-button",
  TRANSFER_OWNERSHIP_SELECT: "course-transfer-ownership-select",
  transferOwnershipOption: (userId: string) => `course-transfer-ownership-option-${userId}`,
  ENROLL_BUTTON: "course-overview-enroll-button",
  LOGIN_ENROLL_LINK: "course-overview-login-enroll-link",
  ACTIONS: "course-overview-actions",
  START_LEARNING_BUTTON: "course-overview-start-learning-button",
  REPEAT_BUTTON: "course-repeat-button",
  REPETITION_PROGRESS: "course-repetition-progress",
  LEARNING_OUTCOMES: "course-overview-learning-outcomes",
  ABOUT_TAB: "course-overview-about-tab",
  STUDENTS_TAB: "course-overview-students-tab",
  ABOUT_PANEL: "course-overview-about-panel",
  ABOUT_DESCRIPTION: "course-overview-about-description",
} as const;

export const COURSE_TOC_HANDLES = {
  chapter: (chapterId: string) => `course-toc-chapter-${chapterId}`,
  lesson: (lessonId: string) => `course-toc-lesson-${lessonId}`,
  lessonTypeIcon: (lessonId: string) => `course-toc-lesson-type-icon-${lessonId}`,
  lessonTypeTooltip: (lessonId: string) => `course-toc-lesson-type-tooltip-${lessonId}`,
  LESSON_TITLE: "lesson-title",
} as const;

const reactionHandleValue = (reaction: string) => reaction.codePointAt(0)?.toString(16) ?? reaction;

export const COURSE_DISCUSSION_HANDLES = {
  TAB: "course-discussion-tab",
  ROOT: "course-discussion-root",
  EMPTY_STATE: "course-discussion-empty-state",
  THREAD_FORM: "course-discussion-thread-form",
  THREAD_INPUT: "course-discussion-thread-input",
  THREAD_SEND_BUTTON: "course-discussion-thread-send-button",
  THREAD_MENTION_LIST: "course-discussion-thread-mention-list",
  MENTION_TOAST: "course-discussion-mention-toast",
  threadMentionOption: (userId: string) => `course-discussion-thread-mention-option-${userId}`,
  thread: (messageId: string) => `course-discussion-thread-${messageId}`,
  message: (messageId: string) => `course-discussion-message-${messageId}`,
  messageContent: (messageId: string) => `course-discussion-message-content-${messageId}`,
  messageReplyAction: (messageId: string) => `course-discussion-message-reply-${messageId}`,
  threadFollowButton: (messageId: string) => `course-discussion-thread-follow-${messageId}`,
  messageDeleteAction: (messageId: string) => `course-discussion-message-delete-${messageId}`,
  messageReactionAction: (messageId: string, reaction: string) =>
    `course-discussion-message-reaction-action-${messageId}-${reactionHandleValue(reaction)}`,
  messageReactionSummary: (messageId: string, reaction: string) =>
    `course-discussion-message-reaction-summary-${messageId}-${reactionHandleValue(reaction)}`,
  messageAuthorPresence: (messageId: string) =>
    `course-discussion-message-author-presence-${messageId}`,
  repliesToggle: (messageId: string) => `course-discussion-replies-toggle-${messageId}`,
  replies: (messageId: string) => `course-discussion-replies-${messageId}`,
  replyForm: (messageId: string) => `course-discussion-reply-form-${messageId}`,
  replyInput: (messageId: string) => `course-discussion-reply-input-${messageId}`,
  replySendButton: (messageId: string) => `course-discussion-reply-send-button-${messageId}`,
  LOAD_MORE_REPLIES_BUTTON: "course-discussion-load-more-replies-button",
  PAGINATION_PREVIOUS_BUTTON: "course-discussion-pagination-previous-button",
  PAGINATION_NEXT_BUTTON: "course-discussion-pagination-next-button",
  paginationPageButton: (page: number) => `course-discussion-pagination-page-${page}`,
  DELETE_DIALOG: "course-discussion-delete-dialog",
  DELETE_DIALOG_CANCEL_BUTTON: "course-discussion-delete-dialog-cancel-button",
  DELETE_DIALOG_CONFIRM_BUTTON: "course-discussion-delete-dialog-confirm-button",
} as const;

export const COURSE_ENROLLED_HANDLES = {
  ROOT: "course-enrolled-root",
  SEARCH_INPUT: "course-enrolled-search-input",
  GROUPS_FILTER: "course-enrolled-groups-filter",
  groupFilterOption: (groupId: string) => `course-enrolled-groups-filter-option-${groupId}`,
  USER_ACTIONS_TRIGGER: "course-enrolled-user-actions-trigger",
  USER_ENROLL_SELECTED_ACTION: "course-enrolled-user-enroll-selected-action",
  USER_UNENROLL_SELECTED_ACTION: "course-enrolled-user-unenroll-selected-action",
  GROUP_ACTIONS_TRIGGER: "course-enrolled-group-actions-trigger",
  GROUP_ENROLL_ACTION: "course-enrolled-group-enroll-action",
  GROUP_UNENROLL_ACTION: "course-enrolled-group-unenroll-action",
  TABLE: "course-enrolled-table",
  row: (userId: string) => `course-enrolled-row-${userId}`,
  ROW_PATTERN: /^course-enrolled-row-[0-9a-f-]{36}$/,
  rowCheckbox: (userId: string) => `course-enrolled-row-checkbox-${userId}`,
  statusBadge: (userId: string, status: CourseEnrollment) =>
    `course-enrolled-status-${userId}-${status}`,
  sortButton: (field: "firstName" | "lastName" | "email" | "isEnrolledByGroup" | "enrolledAt") =>
    `course-enrolled-sort-${field}`,
  USER_ENROLL_DIALOG: "course-enrolled-user-enroll-dialog",
  USER_ENROLL_CONFIRM_BUTTON: "course-enrolled-user-enroll-confirm-button",
  USER_UNENROLL_DIALOG: "course-enrolled-user-unenroll-dialog",
  USER_UNENROLL_CONFIRM_BUTTON: "course-enrolled-user-unenroll-confirm-button",
  GROUP_ENROLL_DIALOG: "course-enrolled-group-enroll-dialog",
  GROUP_ENROLL_SUBMIT_BUTTON: "course-enrolled-group-enroll-submit-button",
  groupEnrollItem: (groupId: string) => `course-enrolled-group-enroll-item-${groupId}`,
  groupEnrollCheckbox: (groupId: string) => `course-enrolled-group-enroll-checkbox-${groupId}`,
  groupMandatorySwitch: (groupId: string) => `course-enrolled-group-mandatory-switch-${groupId}`,
  groupDeadlineButton: (groupId: string) => `course-enrolled-group-deadline-button-${groupId}`,
  GROUP_UNENROLL_DIALOG: "course-enrolled-group-unenroll-dialog",
  GROUP_UNENROLL_SUBMIT_BUTTON: "course-enrolled-group-unenroll-submit-button",
  groupUnenrollItem: (groupId: string) => `course-enrolled-group-unenroll-item-${groupId}`,
  groupUnenrollCheckbox: (groupId: string) => `course-enrolled-group-unenroll-checkbox-${groupId}`,
} as const;
