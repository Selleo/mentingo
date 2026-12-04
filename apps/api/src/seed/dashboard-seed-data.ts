import type {
  DashboardSeedAssignment,
  DashboardSeedLiveTraining,
  DashboardSeedPersonalCourse,
} from "./seed.types";

export const DASHBOARD_SEED_LEARNER_COUNT = 36;
export const DASHBOARD_SEED_EMAIL_PREFIX = "user+dashboard+";
export const DASHBOARD_SEED_LIVE_UID_PREFIX = "dashboard-seed-live:";
export const DASHBOARD_SEED_RANDOM_SEED = 2026;
export const DASHBOARD_SEED_MIN_COURSES = 4;

/** `memberCount` learners are taken from the demo learner pool, in order, with overlap. */
export const DASHBOARD_SEED_GROUPS = [
  { key: "sales", name: "Sales Team", memberCount: 9 },
  { key: "engineering", name: "Engineering", memberCount: 11 },
  { key: "support", name: "Customer Success", memberCount: 8 },
  { key: "marketing", name: "Marketing", memberCount: 7 },
  { key: "newHires", name: "New Hires – Winter 2026", memberCount: 10 },
  { key: "leadership", name: "Team Leads", memberCount: 5 },
] as const;

/** The main student joins these groups, so their required courses show on the dashboard. */
export const DASHBOARD_SEED_STUDENT_GROUP_KEYS = ["engineering", "newHires"];

/**
 * Mandatory courses per group. Due dates are spread so the admin sees overdue, due-this-week
 * and later deadlines, and the calendar has course deadlines across the month.
 */
export const DASHBOARD_SEED_ASSIGNMENTS: DashboardSeedAssignment[] = [
  { groupKey: "sales", courseIndex: 0, dueInDays: -12 },
  { groupKey: "sales", courseIndex: 4, dueInDays: 3 },
  { groupKey: "sales", courseIndex: 9, dueInDays: 26 },
  { groupKey: "engineering", courseIndex: 1, dueInDays: -3 },
  { groupKey: "engineering", courseIndex: 3, dueInDays: null },
  { groupKey: "engineering", courseIndex: 8, dueInDays: 11 },
  { groupKey: "support", courseIndex: 5, dueInDays: -1 },
  { groupKey: "support", courseIndex: 0, dueInDays: 6 },
  { groupKey: "marketing", courseIndex: 6, dueInDays: 2 },
  { groupKey: "marketing", courseIndex: 10, dueInDays: -20 },
  { groupKey: "newHires", courseIndex: 2, dueInDays: 4 },
  { groupKey: "newHires", courseIndex: 7, dueInDays: 18 },
  { groupKey: "newHires", courseIndex: 11, dueInDays: 5 },
  { groupKey: "leadership", courseIndex: 9, dueInDays: -6 },
  { groupKey: "leadership", courseIndex: 4, dueInDays: 1 },
];

/** Chance of each outcome for demo learners in group courses. */
export const DASHBOARD_SEED_LEARNER_OUTCOMES = {
  completed: 0.35,
  inProgress: 0.4,
};

export const DASHBOARD_SEED_CERTIFICATE_CHANCE = 0.6;

/**
 * The main student's own courses. Group courses must match an assignment above so the
 * enrollment is tied to that group and its due date.
 */
export const DASHBOARD_SEED_STUDENT_COURSES: DashboardSeedPersonalCourse[] = [
  { courseIndex: 1, progress: 0.4, groupKey: "engineering", lastOpenedDaysAgo: 1 },
  { courseIndex: 2, progress: 0, groupKey: "newHires", lastOpenedDaysAgo: 0 },
  { courseIndex: 7, progress: 0.7, groupKey: "newHires", lastOpenedDaysAgo: 2 },
  { courseIndex: 11, progress: 0.2, groupKey: "newHires", lastOpenedDaysAgo: 5 },
  { courseIndex: 3, progress: 0.15, groupKey: "engineering", lastOpenedDaysAgo: 9 },
  { courseIndex: 8, progress: 1, groupKey: "engineering", lastOpenedDaysAgo: 14 },
  { courseIndex: 12, progress: 0.85, groupKey: null, lastOpenedDaysAgo: 0 },
  { courseIndex: 13, progress: 0.55, groupKey: null, lastOpenedDaysAgo: 3 },
  { courseIndex: 14, progress: 1, groupKey: null, lastOpenedDaysAgo: 21 },
  { courseIndex: 15, progress: 1, groupKey: null, lastOpenedDaysAgo: 40 },
  { courseIndex: 16, progress: 1, groupKey: null, lastOpenedDaysAgo: 75 },
  { courseIndex: 17, progress: 0, groupKey: null, lastOpenedDaysAgo: 0 },
];

/** The student's most recent certificate expires this many days from today. */
export const DASHBOARD_SEED_EXPIRING_CERTIFICATE_DAYS = 45;

export const DASHBOARD_SEED_LIVE_TRAININGS: DashboardSeedLiveTraining[] = [
  {
    title: "Kick-off: Winter onboarding cohort",
    description: "Meet your mentors, the plan for the first month and how to use the platform.",
    dayOffset: -9,
    startHourUtc: 9,
    durationMinutes: 60,
    deliveryType: "online",
    location: null,
  },
  {
    title: "Workshop: Giving effective feedback",
    description: "Practical exercises on the SBI feedback model, in small groups.",
    dayOffset: -4,
    startHourUtc: 13,
    durationMinutes: 90,
    deliveryType: "offline",
    location: "Warsaw HQ, room Wisła",
  },
  {
    title: "Office hours with the product team",
    description: "Bring your questions about the roadmap and recent releases.",
    dayOffset: 0,
    startHourUtc: 14,
    durationMinutes: 45,
    deliveryType: "online",
    location: null,
  },
  {
    title: "Security awareness: phishing in 2026",
    description: "Live walkthrough of real phishing examples and how to report them.",
    dayOffset: 2,
    startHourUtc: 10,
    durationMinutes: 60,
    deliveryType: "online",
    location: null,
  },
  {
    title: "Sales masterclass: discovery calls",
    description: "Role-play of discovery calls with feedback from senior account executives.",
    dayOffset: 5,
    startHourUtc: 12,
    durationMinutes: 120,
    deliveryType: "offline",
    location: "Kraków office, room Wawel",
  },
  {
    title: "Q&A: Data privacy and GDPR basics",
    description: "Ask our DPO anything about handling customer data.",
    dayOffset: 8,
    startHourUtc: 15,
    durationMinutes: 45,
    deliveryType: "online",
    location: null,
  },
  {
    title: "Leadership circle: running 1:1s",
    description: "Peer session for team leads on structuring regular 1:1 meetings.",
    dayOffset: 13,
    startHourUtc: 8,
    durationMinutes: 60,
    deliveryType: "online",
    location: null,
  },
  {
    title: "Customer Success summit",
    description: "Half-day of talks on retention, onboarding and support quality.",
    dayOffset: 19,
    startHourUtc: 9,
    durationMinutes: 240,
    deliveryType: "offline",
    location: "Gdańsk, Olivia Business Centre",
  },
  {
    title: "Demo day: AI Mentor practice scenarios",
    description: "See how teams use AI Mentor role-plays to prepare for difficult conversations.",
    dayOffset: 27,
    startHourUtc: 13,
    durationMinutes: 60,
    deliveryType: "online",
    location: null,
  },
  {
    title: "Year-end learning retrospective",
    description: "Highlights from this year's learning and the plan for the next quarter.",
    dayOffset: 34,
    startHourUtc: 11,
    durationMinutes: 75,
    deliveryType: "online",
    location: null,
  },
];

export const DASHBOARD_SEED_STUDENT_TODOS = [
  { title: "Finish the chapter on secure coding before Friday", isDone: false },
  { title: "Book a slot for the phishing awareness session", isDone: false },
  { title: "Ask my buddy about the deployment checklist", isDone: false },
  { title: "Review notes from the feedback workshop", isDone: false },
  { title: "Retake the onboarding quiz (aim for 90%+)", isDone: false },
  { title: "Download my certificate for the HR file", isDone: true },
  { title: "Set up my profile photo and job title", isDone: true },
];

export const DASHBOARD_SEED_ADMIN_TODOS = [
  { title: "Remind Sales about the overdue compliance course", isDone: false },
  { title: "Assign the new hires to the Winter onboarding path", isDone: false },
  { title: "Prepare Q1 training completion report for management", isDone: false },
  { title: "Approve the new Customer Success course draft", isDone: false },
  { title: "Check certificate expiry dates for Team Leads", isDone: false },
  { title: "Publish the year-end retrospective announcement", isDone: true },
];

export const DASHBOARD_SEED_STUDENT_XP = { lifetime: 1840, spendable: 1210 };
export const DASHBOARD_SEED_ADMIN_XP = { lifetime: 620, spendable: 620 };

/** How many achievement levels the student has earned, spread over the last weeks. */
export const DASHBOARD_SEED_STUDENT_EARNED_LEVELS = 6;
