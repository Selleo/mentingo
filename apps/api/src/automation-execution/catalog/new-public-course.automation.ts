import {
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_MAPPING_TYPES,
  BUILT_IN_EMAIL_TEMPLATE_KEYS,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";

import type { BuiltInAutomationDefinition } from "../automation-execution.types";

export const newPublicCourseAutomation: BuiltInAutomationDefinition = {
  eventKind: AUTOMATION_EVENT_KINDS.NEW_PUBLIC_COURSE,
  name: {
    [SUPPORTED_LANGUAGES.EN]: "New public course",
    [SUPPORTED_LANGUAGES.PL]: "Nowy publiczny kurs",
    [SUPPORTED_LANGUAGES.DE]: "Neuer öffentlicher Kurs",
    [SUPPORTED_LANGUAGES.FR]: "Nouveau cours public",
    [SUPPORTED_LANGUAGES.ES]: "Nuevo curso público",
    [SUPPORTED_LANGUAGES.CS]: "Nový veřejný kurz",
    [SUPPORTED_LANGUAGES.LT]: "Naujas viešas kursas",
  },
  description: {
    [SUPPORTED_LANGUAGES.EN]:
      "Sent to learners once, the first time a course is published to everyone.",
    [SUPPORTED_LANGUAGES.PL]:
      "Wysyłane jednorazowo do uczestników, gdy kurs zostanie po raz pierwszy opublikowany dla wszystkich.",
    [SUPPORTED_LANGUAGES.DE]:
      "Wird einmalig an Lernende gesendet, wenn ein Kurs zum ersten Mal für alle veröffentlicht wird.",
    [SUPPORTED_LANGUAGES.FR]:
      "Envoyée une fois aux apprenants, la première fois qu’un cours est publié pour tous.",
    [SUPPORTED_LANGUAGES.ES]:
      "Se envía una vez a los participantes, la primera vez que un curso se publica para todos.",
    [SUPPORTED_LANGUAGES.CS]:
      "Odesílá se jednou účastníkům, když je kurz poprvé zveřejněn pro všechny.",
    [SUPPORTED_LANGUAGES.LT]:
      "Siunčiama vieną kartą besimokantiesiems, kai kursas pirmą kartą paskelbiamas visiems.",
  },
  templateKey: BUILT_IN_EMAIL_TEMPLATE_KEYS.NEW_PUBLIC_COURSE,
  isDisabledByDefault: true,
  mappings: {
    course_name: { type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD, field: "course_name" },
    course_link: { type: AUTOMATION_MAPPING_TYPES.EVENT_FIELD, field: "course_link" },
  },
};
