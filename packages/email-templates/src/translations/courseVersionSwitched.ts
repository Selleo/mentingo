import { SupportedLanguages } from "@repo/shared";
import { EmailContent } from "types";

export const getCourseVersionSwitchedEmailTranslations = (
  language: SupportedLanguages,
  courseName: string,
  courseVersion: string,
) => {
  const emailContent: Record<SupportedLanguages, EmailContent> = {
    en: {
      heading: "Your course has a new version",
      paragraphs: [
        `You have been moved to version ${courseVersion} of ${courseName}.`,
        "Lessons that did not change keep your progress. Lessons that are new or changed need to be completed again.",
      ],
      buttonText: "OPEN COURSE",
    },
    pl: {
      heading: "Twój kurs ma nową wersję",
      paragraphs: [
        `Przeniesiono Cię do wersji ${courseVersion} kursu ${courseName}.`,
        "Lekcje, które się nie zmieniły, zachowują Twój postęp. Nowe lub zmienione lekcje trzeba ukończyć ponownie.",
      ],
      buttonText: "PRZEJDŹ DO KURSU",
    },
    de: {
      heading: "Dein Kurs hat eine neue Version",
      paragraphs: [
        `Du wurdest auf Version ${courseVersion} von ${courseName} umgestellt.`,
        "Unveränderte Lektionen behalten deinen Fortschritt. Neue oder geänderte Lektionen musst du erneut abschließen.",
      ],
      buttonText: "KURS ÖFFNEN",
    },
    lt: {
      heading: "Tavo kursas turi naują versiją",
      paragraphs: [
        `Buvai perkeltas į kurso ${courseName} versiją ${courseVersion}.`,
        "Nepasikeitusiose pamokose tavo pažanga išlieka. Naujas arba pakeistas pamokas reikės baigti iš naujo.",
      ],
      buttonText: "ATIDARYTI KURSĄ",
    },
    cs: {
      heading: "Tvůj kurz má novou verzi",
      paragraphs: [
        `Byl jsi převeden na verzi ${courseVersion} kurzu ${courseName}.`,
        "Lekce, které se nezměnily, si ponechávají tvůj postup. Nové nebo změněné lekce je třeba dokončit znovu.",
      ],
      buttonText: "OTEVŘÍT KURZ",
    },
    es: {
      heading: "Tu curso tiene una nueva versión",
      paragraphs: [
        `Te hemos pasado a la versión ${courseVersion} de ${courseName}.`,
        "Las lecciones que no han cambiado conservan tu progreso. Las lecciones nuevas o modificadas deben completarse de nuevo.",
      ],
      buttonText: "ABRIR CURSO",
    },
    fr: {
      heading: "Votre cours a une nouvelle version",
      paragraphs: [
        `Vous êtes passé à la version ${courseVersion} de ${courseName}.`,
        "Les leçons inchangées conservent votre progression. Les leçons nouvelles ou modifiées doivent être terminées à nouveau.",
      ],
      buttonText: "OUVRIR LE COURS",
    },
  };

  return emailContent[language];
};
