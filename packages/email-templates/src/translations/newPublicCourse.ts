import { SupportedLanguages } from "@repo/shared";
import { EmailContent } from "types";

export const getNewPublicCourseEmailTranslations = (
  language: SupportedLanguages,
  courseName: string,
) => {
  const emailContent: Record<SupportedLanguages, EmailContent> = {
    en: {
      heading: "New course available",
      paragraphs: [
        `${courseName} has just been published and is open to everyone.`,
        "Take a look and start learning whenever you're ready.",
      ],
      buttonText: "VIEW COURSE",
    },
    pl: {
      heading: "Nowy kurs dostępny",
      paragraphs: [
        `Kurs ${courseName} został właśnie opublikowany i jest dostępny dla wszystkich.`,
        "Zajrzyj do niego i zacznij naukę, kiedy tylko zechcesz.",
      ],
      buttonText: "ZOBACZ KURS",
    },
    de: {
      heading: "Neuer Kurs verfügbar",
      paragraphs: [
        `${courseName} wurde gerade veröffentlicht und steht allen offen.`,
        "Schau ihn dir an und beginne mit dem Lernen, wann immer du bereit bist.",
      ],
      buttonText: "KURS ANSEHEN",
    },
    lt: {
      heading: "Naujas kursas prieinamas",
      paragraphs: [
        `Kursas ${courseName} ką tik paskelbtas ir prieinamas visiems.`,
        "Peržiūrėk jį ir pradėk mokytis, kai tik būsi pasiruošęs.",
      ],
      buttonText: "PERŽIŪRĖTI KURSĄ",
    },
    cs: {
      heading: "Nový kurz k dispozici",
      paragraphs: [
        `Kurz ${courseName} byl právě zveřejněn a je otevřený všem.`,
        "Podívej se na něj a začni se učit, kdykoli budeš připraven.",
      ],
      buttonText: "ZOBRAZIT KURZ",
    },
    es: {
      heading: "Nuevo curso disponible",
      paragraphs: [
        `${courseName} acaba de publicarse y está abierto a todos.`,
        "Échale un vistazo y empieza a aprender cuando quieras.",
      ],
      buttonText: "VER CURSO",
    },
    fr: {
      heading: "Nouveau cours disponible",
      paragraphs: [
        `${courseName} vient d'être publié et est ouvert à tous.`,
        "Découvrez-le et commencez à apprendre quand vous le souhaitez.",
      ],
      buttonText: "VOIR LE COURS",
    },
  };

  return emailContent[language];
};
