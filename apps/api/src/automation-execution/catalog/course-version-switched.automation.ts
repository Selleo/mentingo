import {
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_MAPPING_TYPES,
  BUILT_IN_EMAIL_TEMPLATE_KEYS,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";

import type { BuiltInAutomationDefinition } from "../automation-execution.types";

export const courseVersionSwitchedAutomation: BuiltInAutomationDefinition = {
  eventKind: AUTOMATION_EVENT_KINDS.COURSE_VERSION_SWITCHED,
  name: {
    [SUPPORTED_LANGUAGES.EN]: "Moved to a new course version",
    [SUPPORTED_LANGUAGES.PL]: "Przeniesienie do nowej wersji kursu",
    [SUPPORTED_LANGUAGES.DE]: "Auf neue Kursversion umgestellt",
    [SUPPORTED_LANGUAGES.FR]: "Passage à une nouvelle version du cours",
    [SUPPORTED_LANGUAGES.ES]: "Cambio a una nueva versión del curso",
    [SUPPORTED_LANGUAGES.CS]: "Převod na novou verzi kurzu",
    [SUPPORTED_LANGUAGES.LT]: "Perkelta į naują kurso versiją",
  },
  description: {
    [SUPPORTED_LANGUAGES.EN]:
      "Sent when an administrator moves a learner to a course's newest version.",
    [SUPPORTED_LANGUAGES.PL]:
      "Wysyłane, gdy administrator przenosi uczestnika do najnowszej wersji kursu.",
    [SUPPORTED_LANGUAGES.DE]:
      "Wird gesendet, wenn ein Administrator einen Lernenden auf die neueste Kursversion umstellt.",
    [SUPPORTED_LANGUAGES.FR]:
      "Envoyée lorsqu’un administrateur fait passer un apprenant à la dernière version d’un cours.",
    [SUPPORTED_LANGUAGES.ES]:
      "Se envía cuando un administrador pasa a un participante a la versión más reciente de un curso.",
    [SUPPORTED_LANGUAGES.CS]:
      "Odesílá se, když administrátor převede účastníka na nejnovější verzi kurzu.",
    [SUPPORTED_LANGUAGES.LT]:
      "Siunčiama, kai administratorius perkelia besimokantįjį į naujausią kurso versiją.",
  },
  templateKey: BUILT_IN_EMAIL_TEMPLATE_KEYS.COURSE_VERSION_SWITCHED,
  mappings: {
    course_name: { type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD, field: "course_name" },
    course_link: { type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD, field: "course_link" },
    course_version: { type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD, field: "course_version" },
  },
};
