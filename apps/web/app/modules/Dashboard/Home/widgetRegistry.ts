import { DASHBOARD_WIDGET_TYPES, type DashboardWidgetType } from "@repo/shared";
import {
  Award,
  BookOpen,
  CalendarDays,
  CircleAlert,
  ClipboardCheck,
  GraduationCap,
  ListTodo,
  Trophy,
  TrendingUp,
} from "lucide-react";

import { AiMentor } from "~/assets/svgs/lesson-types";

import { DASHBOARD_WIDGET_DATA_SCOPES, type DashboardWidgetModule } from "./types";
import { WidgetAdminDeadlineRisks } from "./widgets/admin-deadline-risks";
import { WidgetAdminTrainingCompletion } from "./widgets/admin-training-completion";
import { WidgetEventCalendar } from "./widgets/event-calendar";
import { WidgetStudentAiMentorPractice } from "./widgets/student-ai-mentor-practice";
import { WidgetStudentCertificates } from "./widgets/student-certificates";
import { WidgetStudentContinueLearning } from "./widgets/student-continue-learning";
import { WidgetStudentCourseCompletion } from "./widgets/student-course-completion";
import { WidgetStudentGamification } from "./widgets/student-gamification";
import { WidgetStudentRequiredCourse } from "./widgets/student-required-course";
import { WidgetTodoTasks } from "./widgets/todo-tasks";

export const TODO_TASKS_WIDGET_ID = DASHBOARD_WIDGET_TYPES.TODO_LIST;

export type DashboardWidgetRegistry = Record<DashboardWidgetType, DashboardWidgetModule>;

export const DASHBOARD_WIDGET_REGISTRY: DashboardWidgetRegistry = {
  [DASHBOARD_WIDGET_TYPES.TRAINING_COMPLETION]: {
    titleKey: "dashboardHome.widgets.training_completion.title",
    descriptionKey: "dashboardHome.widgets.training_completion.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.OTHER_USERS,
    icon: TrendingUp,
    iconClassName: "text-mds-text-muted",
    component: WidgetAdminTrainingCompletion,
  },
  [DASHBOARD_WIDGET_TYPES.DEADLINE_RISKS]: {
    titleKey: "dashboardHome.widgets.deadline_risks.title",
    descriptionKey: "dashboardHome.widgets.deadline_risks.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.OTHER_USERS,
    icon: CircleAlert,
    iconClassName: "text-mds-text-muted",
    component: WidgetAdminDeadlineRisks,
  },
  [DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR]: {
    titleKey: "dashboardHome.widgets.event_calendar.title",
    descriptionKey: "dashboardHome.widgets.event_calendar.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: CalendarDays,
    iconClassName: "text-mds-text-muted",
    // Phones stack the event list under the calendar; one more row shows about 1.5 event cards
    // under it, and the rest scrolls inside the card.
    mobileRows: 3,
    component: WidgetEventCalendar,
  },
  [DASHBOARD_WIDGET_TYPES.CONTINUE_LEARNING]: {
    titleKey: "dashboardHome.widgets.continue_learning.title",
    descriptionKey: "dashboardHome.widgets.studentTiles.continueLearning.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: BookOpen,
    iconClassName: "text-mds-text-muted",
    component: WidgetStudentContinueLearning,
  },
  [DASHBOARD_WIDGET_TYPES.REQUIRED_COURSES]: {
    titleKey: "dashboardHome.widgets.required_course.title",
    descriptionKey: "dashboardHome.widgets.studentTiles.requiredCourse.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: GraduationCap,
    iconClassName: "text-mds-text-muted",
    component: WidgetStudentRequiredCourse,
  },
  [DASHBOARD_WIDGET_TYPES.COURSE_COMPLETION]: {
    titleKey: "dashboardHome.widgets.course_completion.title",
    descriptionKey: "dashboardHome.widgets.studentTiles.courseCompletion.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: ClipboardCheck,
    iconClassName: "text-mds-text-muted",
    component: WidgetStudentCourseCompletion,
  },
  [DASHBOARD_WIDGET_TYPES.CERTIFICATES]: {
    titleKey: "dashboardHome.widgets.certificates.title",
    descriptionKey: "dashboardHome.widgets.studentTiles.certificates.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: Award,
    iconClassName: "text-mds-text-muted",
    component: WidgetStudentCertificates,
  },
  [DASHBOARD_WIDGET_TYPES.AI_MENTOR_PRACTICE]: {
    titleKey: "dashboardHome.widgets.ai_mentor_practice.title",
    descriptionKey: "dashboardHome.widgets.studentTiles.aiMentorPractice.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: AiMentor,
    iconClassName: "text-mds-text-muted",
    component: WidgetStudentAiMentorPractice,
  },
  [DASHBOARD_WIDGET_TYPES.GAMIFICATION]: {
    titleKey: "dashboardHome.widgets.gamification.title",
    descriptionKey: "dashboardHome.widgets.studentTiles.gamification.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: Trophy,
    iconClassName: "text-mds-text-muted",
    component: WidgetStudentGamification,
  },
  [TODO_TASKS_WIDGET_ID]: {
    titleKey: "dashboardHome.widgets.todoTasks.title",
    descriptionKey: "dashboardHome.widgets.todoTasks.description",
    dataScope: DASHBOARD_WIDGET_DATA_SCOPES.PERSONAL,
    icon: ListTodo,
    component: WidgetTodoTasks,
  },
};
