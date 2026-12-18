import {
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_PLACEHOLDER_TYPES,
  AUTOMATION_FIELD_SENSITIVITIES,
  type AutomationEventDefinition,
} from "@repo/shared";

/** Stable event metadata is independent of email template publications. */
export const AUTOMATION_EVENT_DEFINITIONS: Omit<AutomationEventDefinition, "providedVariables">[] =
  [
    {
      kind: AUTOMATION_EVENT_KINDS.WELCOME,
      label: "Welcome",
      description: "Sent when a learner's account is created.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "courses_link",
          label: "Courses link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.PASSWORD_RECOVERY,
      label: "Password recovery",
      description: "Sent when a learner requests a password reset.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "name",
          label: "Name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Alex",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "reset_link",
          label: "Reset link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.invalid/account-action",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ACCOUNT_ACTION_LINK,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.PASSWORD_REMINDER,
      label: "Password creation reminder",
      description: "Sent when a user needs to finish creating a password.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "create_password_link",
          label: "Create password link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.invalid/account-action",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ACCOUNT_ACTION_LINK,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_INVITE,
      label: "User invitation",
      description: "Sent when a user is invited to the platform.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "invited_by_user_name",
          label: "Inviting user name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Jordan",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "create_password_link",
          label: "Create password link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.invalid/account-action",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ACCOUNT_ACTION_LINK,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_FIRST_LOGIN,
      label: "First login",
      description: "Sent after a learner's first successful login.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "name",
          label: "Name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Alex",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "courses_url",
          label: "Courses link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_ASSIGNED_TO_GROUP,
      label: "Group assignment",
      description: "Sent when a user becomes a new member of the selected group.",
      recipientPolicy:
        "The user newly assigned to the group, not existing group members or the assigning administrator.",
      fields: [
        {
          key: "group_id",
          label: "Group ID",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "00000000-0000-4000-8000-000000000001",
        },
        {
          key: "group_name",
          label: "Group name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "New managers",
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_ASSIGNED_TO_COURSE,
      label: "Course assignment",
      description: "Sent when a learner is assigned to a course.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "formatted_course_due_date",
          label: "Formatted course due date",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "30 September 2026",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_SHORT_INACTIVITY,
      label: "Short inactivity reminder",
      description: "Sent when a learner has recently stopped progressing.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_LONG_INACTIVITY,
      label: "Long inactivity reminder",
      description: "Sent when a learner has been inactive for a longer period.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_FINISHED_CHAPTER,
      label: "Chapter completion",
      description: "Sent when a learner completes a chapter.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "chapter_name",
          label: "Chapter name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Difficult conversations",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.USER_FINISHED_COURSE,
      label: "Course completion",
      description: "A learner completes a course. Email actions select their audience.",
      recipientPolicy:
        "The completing learner, or eligible administrators respecting personal notification preferences, selected by each email action.",
      fields: [
        {
          key: "user_name",
          label: "Learner name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Alex",
        },
        {
          key: "progress_link",
          label: "Progress link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/course/leadership",
        },
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "button_link",
          label: "Action link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "has_certificate",
          label: "Has certificate",
          type: AUTOMATION_PLACEHOLDER_TYPES.BOOLEAN,
          sampleValue: true,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.CERTIFICATE_EXPIRATION_WARNING,
      label: "Certificate expiration warning",
      description: "Sent before a learner's certificate expires.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "expires_at",
          label: "Expiration date",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "30 September 2026",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.COURSE_VERSION_SWITCHED,
      label: "Moved to a new course version",
      description: "Sent when an administrator moves a learner to a course's newest version.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_version",
          label: "Course version",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "2.0",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.CERTIFICATE_EXPIRED,
      label: "Certificate expired",
      description: "Sent when a learner's certificate expires or is reset.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "reason",
          label: "Archive reason",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "manual_reset",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.ADMIN_NEW_USER,
      label: "New user notification",
      description: "Sent to administrators when a new user registers.",
      recipientPolicy:
        "Eligible administrators selected by the event producer, respecting personal notification preferences.",
      fields: [
        {
          key: "user_name",
          label: "User name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Alex",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "profile_link",
          label: "Profile link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/users/alex",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.ADMIN_OVERDUE_COURSES,
      label: "Overdue courses notification",
      description: "Sent to administrators about learners with overdue courses.",
      recipientPolicy:
        "Eligible administrators selected by the event producer, respecting personal notification preferences.",
      fields: [
        {
          key: "overdue_courses_summary",
          label: "Overdue courses (up to two named, then a count)",
          type: AUTOMATION_PLACEHOLDER_TYPES.LOCALIZED_STRING,
          sampleValue: "Leadership essentials, Phishing basics and 2 more",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "overdue_learners_count",
          label: "Number of learners with overdue courses",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 23,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "overdue_courses_count",
          label: "Number of overdue courses",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 4,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "courses_link",
          label: "Report link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/reports",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.ADMIN_COURSE_DUE_DATES_AT_RISK,
      label: "Course due dates at risk",
      description:
        "Sent to administrators once per due date, five days before it, about learners who have not finished those courses yet.",
      recipientPolicy:
        "Eligible administrators selected by the event producer, respecting personal notification preferences.",
      fields: [
        {
          key: "at_risk_courses_summary",
          label: "Courses with an approaching due date (up to two named, then a count)",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials, Phishing basics and 2 more",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "at_risk_learners_count",
          label: "Number of learners who have not completed the courses",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 50,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "at_risk_courses_count",
          label: "Number of courses with an approaching due date",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 4,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "report_link",
          label: "Report link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/reports",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.COURSE_DUE_DATE_REMINDER,
      label: "Course due-date reminder",
      description: "Sent when a course deadline is approaching.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "due_date",
          label: "Due date",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "30 September 2026",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "days_before_due_date",
          label: "Days before due date",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 3,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.MAGIC_LINK,
      label: "Magic link",
      description: "Sent when a user requests a passwordless login link.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "magic_link",
          label: "Magic link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.invalid/account-action",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ACCOUNT_ACTION_LINK,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.COURSE_CHAT_MENTION,
      label: "Course chat mention",
      description: "Sent when a learner is mentioned in course chat.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "message",
          label: "Message",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "You were mentioned in a discussion.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/courses/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "unsubscribe_link",
          label: "Unsubscribe link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/notifications/unsubscribe",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.ANNOUNCEMENT,
      label: "Announcement",
      description: "Sent when an announcement is delivered by email.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "title",
          label: "Title",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Important update",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "content",
          label: "Content",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Here is an important update for your organization.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "button_link",
          label: "Announcement link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/notifications",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.LIVE_TRAINING_STARTED,
      label: "Live training started",
      description: "Sent when a live training is started.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "title",
          label: "Title",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Live training update",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "content",
          label: "Content",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Your live training has an update.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "live_training_link",
          label: "Live training link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/live-training",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.LIVE_TRAINING_REMINDER,
      label: "Live training reminder",
      description: "Sent when a live training is reminder.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "title",
          label: "Title",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Live training update",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "content",
          label: "Content",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Your live training has an update.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "live_training_link",
          label: "Live training link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/live-training",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.LIVE_TRAINING_ENDED,
      label: "Live training ended",
      description: "Sent when a live training is ended.",
      recipientPolicy:
        "Eligible recipients selected by the event producer. Account operations and in-app notifications remain independent.",
      fields: [
        {
          key: "title",
          label: "Title",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Live training update",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "content",
          label: "Content",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Your live training has an update.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "live_training_link",
          label: "Live training link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/live-training",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.QUIZ_ATTEMPT_GRADED,
      label: "Quiz graded",
      description: "Sent when a reviewer grades a learner's quiz answers.",
      recipientPolicy:
        "The learner whose quiz attempt was graded or re-graded. The in-app notification remains independent.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "lesson_name",
          label: "Lesson name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Final quiz",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "score",
          label: "Score",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 80,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "lesson_link",
          label: "Lesson link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/course/leadership/lesson/final-quiz",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.QUIZ_GRADING_DIGEST,
      label: "Grading queue digest",
      description: "Sent once a day when new quiz answers are waiting for grading.",
      recipientPolicy: "Users who can grade quiz answers.",
      fields: [
        {
          key: "new_answers_count",
          label: "New answers",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 3,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "pending_answers_count",
          label: "Answers waiting",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 7,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "grading_queue_link",
          label: "Grading queue link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/quiz-grading",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.FORUM_MENTION,
      label: "Forum mention",
      description: "Sent when a user is mentioned in a forum topic.",
      recipientPolicy:
        "The users mentioned in the forum post who can read the forum. The in-app notification remains independent.",
      fields: [
        {
          key: "authorFullName",
          label: "Author full name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Jane Doe",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "topic_title",
          label: "Topic title",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Onboarding tips",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "message",
          label: "Message",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "You were mentioned in a discussion.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "topic_link",
          label: "Topic link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/forum/topics/onboarding-tips",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "unsubscribe_link",
          label: "Unsubscribe link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/notifications/unsubscribe",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.DISCUSSION_REPLY,
      label: "New replies in a discussion",
      description:
        "Sent about new replies in a course discussion thread or a forum topic, grouped into one email.",
      recipientPolicy:
        "The author of the thread and earlier repliers who can still open the discussion and have not read the in-app notification yet.",
      fields: [
        {
          key: "discussion_name",
          label: "Discussion name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "reply_count",
          label: "New replies",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 3,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "reply_authors",
          label: "Reply authors",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Jane Doe, John Smith",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "latest_reply",
          label: "Latest reply",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Thanks, that solved it for me.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "discussion_link",
          label: "Discussion link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/course/leadership?tab=Discussion",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "unfollow_link",
          label: "Stop following link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/notifications/unsubscribe",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "unsubscribe_link",
          label: "Unsubscribe link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/notifications/unsubscribe",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.TENANT_USER_CAPACITY,
      label: "User capacity alert",
      description:
        "Sent when the organization approaches its user limit (80% of the users in its plan), reaches it, or runs out of user slots including the allowed overflow.",
      recipientPolicy:
        "Active administrators of the organization. The in-app notification remains independent.",
      fields: [
        {
          key: "capacity_title",
          label: "Capacity alert title",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Your organization has reached its user limit",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "capacity_message",
          label: "Capacity alert message",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "200 users are active and your plan includes 200.",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "active_users_count",
          label: "Active users",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 200,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "max_users",
          label: "Users in plan",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 200,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "allowed_users_count",
          label: "Allowed users",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 220,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "users_link",
          label: "Users page link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/admin/users",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.CONTENT_MARKETPLACE_COURSE_UPDATE,
      label: "Marketplace course update",
      description:
        "Sent once per daily check that finds courses added from the content marketplace with a newer version, listing those courses. Each version is announced once.",
      recipientPolicy:
        "Active administrators of the organization. The in-app notification remains independent.",
      fields: [
        {
          key: "courses_with_new_version",
          label: "Courses with a new version (up to two named, then a count)",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials, Phishing basics and 3 more",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "all_courses_with_new_version",
          label: "All courses with a new version",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue:
            "Cyber hygiene, Data privacy, Leadership essentials, Phishing basics and Remote work",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "courses_with_new_version_count",
          label: "Number of courses with a new version",
          type: AUTOMATION_PLACEHOLDER_TYPES.NUMBER,
          sampleValue: 5,
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "marketplace_link",
          label: "Content marketplace link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/content-marketplace",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
    {
      kind: AUTOMATION_EVENT_KINDS.NEW_PUBLIC_COURSE,
      label: "New public course",
      description:
        "Sent once per course, the first time it is published to everyone. Unpublishing and publishing it again does not repeat it.",
      recipientPolicy:
        "Active learners who can browse public courses, except course authors and the person who published the course.",
      fields: [
        {
          key: "course_name",
          label: "Course name",
          type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
          sampleValue: "Leadership essentials",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
        {
          key: "course_link",
          label: "Course link",
          type: AUTOMATION_PLACEHOLDER_TYPES.URL,
          sampleValue: "https://example.com/course/leadership",
          sensitivity: AUTOMATION_FIELD_SENSITIVITIES.ORDINARY,
        },
      ],
    },
  ];
