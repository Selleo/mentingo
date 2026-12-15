import type { SupportedLanguages } from "@repo/shared";
import type { Threshold } from "src/events/tenant/voice.event";

const copy = {
  en: {
    low: "You've used 80% of your Voice Mentor allowance",
    full: "Your Voice Mentor allowance is used up",
    used: "Used",
    remaining: "Remaining",
    renews: "Your allowance renews on",
    trial: "The trial includes one allowance for the entire trial.",
    warning: "When the allowance runs out, learners can continue in text chat.",
    blocked: "Learners can still chat by text. New voice conversations are paused.",
    contact: "Contact your account manager for more voice time.",
    button: "View usage",
  },
  pl: {
    low: "Wykorzystano 80% puli Voice Mentora",
    full: "Pula Voice Mentora została wyczerpana",
    used: "Wykorzystano",
    remaining: "Pozostało",
    renews: "Pula odnowi się",
    trial: "Jedna pula obowiązuje przez cały okres próbny.",
    warning: "Po wyczerpaniu puli kursanci będą mogli kontynuować rozmowę na czacie tekstowym.",
    blocked: "Kursanci nadal mogą pisać na czacie. Nowe rozmowy głosowe są wstrzymane.",
    contact: "Aby dokupić czas rozmów, skontaktuj się z opiekunem klienta.",
    button: "Sprawdź zużycie",
  },
  de: {
    low: "80 % Ihres Voice Mentor-Kontingents sind verbraucht",
    full: "Ihr Voice Mentor-Kontingent ist aufgebraucht",
    used: "Verbraucht",
    remaining: "Verbleibend",
    renews: "Ihr Kontingent erneuert sich am",
    trial: "Das Testkontingent gilt einmalig für den gesamten Testzeitraum.",
    warning: "Wenn das Kontingent aufgebraucht ist, können Lernende im Textchat fortfahren.",
    blocked: "Der Textchat bleibt verfügbar. Neue Sprachgespräche sind pausiert.",
    contact: "Für mehr Gesprächszeit wenden Sie sich an Ihre Kundenbetreuung.",
    button: "Nutzung ansehen",
  },
  fr: {
    low: "Vous avez utilisé 80 % du quota de Voice Mentor",
    full: "Votre quota de Voice Mentor est épuisé",
    used: "Temps utilisé",
    remaining: "Temps restant",
    renews: "Votre quota sera renouvelé le",
    trial: "Un seul quota couvre toute la période d’essai.",
    warning: "Une fois le quota épuisé, les apprenants pourront continuer par écrit.",
    blocked:
      "Les apprenants peuvent toujours écrire. Les nouvelles conversations vocales sont suspendues.",
    contact: "Contactez votre responsable de compte pour obtenir plus de temps.",
    button: "Voir la consommation",
  },
  es: {
    low: "Has usado el 80 % de tu cuota de Voice Mentor",
    full: "Has agotado tu cuota de Voice Mentor",
    used: "Tiempo usado",
    remaining: "Tiempo restante",
    renews: "La cuota se renueva el",
    trial: "La cuota cubre todo el periodo de prueba y no se renueva.",
    warning: "Cuando se agote la cuota, los estudiantes podrán seguir por escrito.",
    blocked: "El chat de texto sigue disponible. Las nuevas conversaciones de voz están en pausa.",
    contact: "Contacta con tu gestor de cuenta para ampliar la cuota.",
    button: "Ver consumo",
  },
  cs: {
    low: "Využili jste 80 % limitu Voice Mentor",
    full: "Vyčerpali jste limit Voice Mentor",
    used: "Využito",
    remaining: "Zbývá",
    renews: "Limit se obnoví dne",
    trial: "Limit platí po celou zkušební dobu a neobnovuje se.",
    warning: "Po vyčerpání limitu mohou studenti pokračovat v textovém chatu.",
    blocked: "Textový chat je stále dostupný. Nové hlasové konverzace jsou pozastaveny.",
    contact: "Pro navýšení limitu kontaktujte svého obchodního zástupce.",
    button: "Zobrazit využití",
  },
  lt: {
    low: "Panaudota 80 % „Voice Mentor“ limito",
    full: "„Voice Mentor“ limitas išnaudotas",
    used: "Panaudota",
    remaining: "Liko",
    renews: "Limitas atsinaujins",
    trial: "Vienas limitas galioja visą bandomąjį laikotarpį.",
    warning: "Išnaudoję limitą, besimokantieji galės tęsti pokalbį raštu.",
    blocked: "Pokalbiai raštu veikia. Nauji pokalbiai balsu laikinai sustabdyti.",
    contact: "Dėl papildomo laiko kreipkitės į savo paskyros vadybininką.",
    button: "Peržiūrėti naudojimą",
  },
};

function duration(seconds: number, language: SupportedLanguages) {
  const whole = Math.floor(seconds);
  const parts = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
  return parts
    .map((value, index) => {
      if (!value && (whole || index !== 2)) return "";
      return new Intl.NumberFormat(language, {
        style: "unit",
        unit: ["hour", "minute", "second"][index],
        unitDisplay: "short",
      }).format(value);
    })
    .filter(Boolean)
    .join(" ");
}

export function voiceAlert(alert: Threshold, language: SupportedLanguages) {
  const labels = copy[language];
  const total = alert.totalSeconds;
  const used = Math.min(alert.usedSeconds, total);
  const remaining = Math.max(0, total - used);
  const full = remaining === 0 || alert.threshold === 100;
  const month = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
  }).format(new Date(alert.occurredAt));
  const [year, monthNumber] = month.split("-").map(Number);
  const renewal = new Date(Date.UTC(year, monthNumber, 1)).toLocaleDateString(language, {
    dateStyle: "long",
    timeZone: "UTC",
  });
  const period = alert.trial ? labels.trial : labels.renews + " " + renewal + ".";
  const summary =
    labels.used +
    " " +
    duration(used, language) +
    " / " +
    duration(total, language) +
    "  ·  " +
    labels.remaining +
    " " +
    duration(remaining, language);
  return {
    title: full ? labels.full : labels.low,
    content: [summary, full ? labels.blocked : labels.warning, period + " " + labels.contact].join(
      "\n\n",
    ),
    button_label: labels.button,
    usage_percent: full ? 100 : Math.floor((100 * used) / total),
  };
}
