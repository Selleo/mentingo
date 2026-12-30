import type { SupportedLanguages } from "../constants/languages";

export interface CertificateRenderTheme {
  titleColor: string;
  certifyTextColor: string;
  nameColor: string;
  courseNameColor: string;
  bodyTextColor: string;
  labelTextColor: string;
  lineColor: string;
  logoColor: string;
}

export const DEFAULT_CERTIFICATE_FONT_COLOR = "#000000";

export const defaultCertificateRenderTheme: CertificateRenderTheme = {
  titleColor: DEFAULT_CERTIFICATE_FONT_COLOR,
  certifyTextColor: DEFAULT_CERTIFICATE_FONT_COLOR,
  nameColor: DEFAULT_CERTIFICATE_FONT_COLOR,
  courseNameColor: DEFAULT_CERTIFICATE_FONT_COLOR,
  bodyTextColor: DEFAULT_CERTIFICATE_FONT_COLOR,
  labelTextColor: DEFAULT_CERTIFICATE_FONT_COLOR,
  lineColor: "#9ca3af",
  logoColor: DEFAULT_CERTIFICATE_FONT_COLOR,
};

export type BuildCertificateMarkupOptions = {
  studentName?: string;
  courseName?: string;
  courseVersion?: string;
  completionDate?: string;
  expiryDate?: string;
  platformLogoUrl?: string | null;
  signatureImageUrl?: string | null;
  backgroundImageUrl?: string | null;
  platformName?: string;
  lang?: SupportedLanguages;
  colorTheme?: CertificateRenderTheme;
  isModal?: boolean;
  isDownload?: boolean;
  certificateKind?: CertificateKind;
  certificateId?: string;
};

export const CERTIFICATE_KIND = {
  COURSE: "course",
  LEARNING_PATH: "learningPath",
} as const;

export type CertificateKind = (typeof CERTIFICATE_KIND)[keyof typeof CERTIFICATE_KIND];

const certificateTranslations = {
  pl: {
    documentTitle: "Certyfikat ukończenia",
    fileName: "Certyfikat",
    certificate: "CERTYFIKAT",
    courseCompletion: "UKOŃCZENIA KURSU",
    certifyThat: "NINIEJSZYM ZAŚWIADCZA SIĘ, ŻE",
    successfulCompletion: {
      [CERTIFICATE_KIND.COURSE]: "ukończył/a kurs",
      [CERTIFICATE_KIND.LEARNING_PATH]: "ukończył/a ścieżkę rozwoju",
    },
    confirmation: "potwierdzając tym samym realizację programu szkoleniowego.",
    date: "Data",
    expiryDate: "Wygasa",
    signature: "Podpis",
    certificateId: "ID certyfikatu",
    courseVersion: "Wersja",
  },
  en: {
    documentTitle: "Certificate of completion",
    fileName: "Certificate",
    certificate: "CERTIFICATE",
    courseCompletion: "OF COURSE COMPLETION",
    certifyThat: "THIS IS TO CERTIFY THAT",
    successfulCompletion: {
      [CERTIFICATE_KIND.COURSE]: "has successfully completed the course",
      [CERTIFICATE_KIND.LEARNING_PATH]: "has successfully completed the development path",
    },
    confirmation: "thereby confirming participation in the full training program.",
    date: "Date",
    expiryDate: "Expires",
    signature: "Signature",
    certificateId: "Certificate ID",
    courseVersion: "Version",
  },
  de: {
    documentTitle: "Abschlusszertifikat",
    fileName: "Zertifikat",
    certificate: "ZERTIFIKAT",
    courseCompletion: "KURSABSCHLUSS",
    certifyThat: "HIERMIT WIRD BESTÄTIGT, DASS",
    successfulCompletion: {
      [CERTIFICATE_KIND.COURSE]: "hat den Kurs erfolgreich abgeschlossen",
      [CERTIFICATE_KIND.LEARNING_PATH]: "hat den Entwicklungspfad erfolgreich abgeschlossen",
    },
    confirmation: "und bestätigt damit die Teilnahme am gesamten Schulungsprogramm.",
    date: "Datum",
    expiryDate: "Läuft ab",
    signature: "Unterschrift",
    certificateId: "Zertifikat-ID",
    courseVersion: "Version",
  },
  lt: {
    documentTitle: "Baigimo sertifikatas",
    fileName: "Sertifikatas",
    certificate: "SERTIFIKATAS",
    courseCompletion: "KURSO PABAIGOS",
    certifyThat: "ŠIUO PATVIRTINAMA, KAD",
    successfulCompletion: {
      [CERTIFICATE_KIND.COURSE]: "sėkmingai baigė kursą",
      [CERTIFICATE_KIND.LEARNING_PATH]: "sėkmingai baigė tobulėjimo kelią",
    },
    confirmation: "taip patvirtindamas dalyvavimą visoje mokymo programoje.",
    date: "Data",
    expiryDate: "Galioja iki",
    signature: "Parašas",
    certificateId: "Sertifikato ID",
    courseVersion: "Versija",
  },
  cs: {
    documentTitle: "Certifikát o absolvování",
    fileName: "Certifikát",
    certificate: "CERTIFIKÁT",
    courseCompletion: "UKONČENÍ KURZU",
    certifyThat: "TÍMTO SE POTVRZUJE, ŽE",
    successfulCompletion: {
      [CERTIFICATE_KIND.COURSE]: "úspěšně absolvoval/a kurz",
      [CERTIFICATE_KIND.LEARNING_PATH]: "úspěšně dokončil/a rozvojovou cestu",
    },
    confirmation: "čímž potvrzuje účast na celém školicím programu.",
    date: "Datum",
    expiryDate: "Platí do",
    signature: "Podpis",
    certificateId: "ID certifikátu",
    courseVersion: "Verze",
  },
  es: {
    documentTitle: "Certificado de finalización",
    fileName: "Certificado",
    certificate: "CERTIFICADO",
    courseCompletion: "DE FINALIZACIÓN DEL CURSO",
    certifyThat: "SE CERTIFICA QUE",
    successfulCompletion: {
      [CERTIFICATE_KIND.COURSE]: "ha completado correctamente el curso",
      [CERTIFICATE_KIND.LEARNING_PATH]: "ha completado correctamente la ruta de desarrollo",
    },
    confirmation: "confirmando así su participación en todo el programa formativo.",
    date: "Fecha",
    expiryDate: "Caduca",
    signature: "Firma",
    certificateId: "ID del certificado",
    courseVersion: "Versión",
  },
  fr: {
    documentTitle: "Certificat de réussite",
    fileName: "Certificat",
    certificate: "CERTIFICAT",
    courseCompletion: "DE RÉUSSITE DU COURS",
    certifyThat: "CECI CERTIFIE QUE",
    successfulCompletion: {
      [CERTIFICATE_KIND.COURSE]: "a terminé avec succès le cours",
      [CERTIFICATE_KIND.LEARNING_PATH]: "a terminé avec succès le parcours de développement",
    },
    confirmation: "confirmant ainsi sa participation à l'ensemble du programme de formation.",
    date: "Date",
    expiryDate: "Expire le",
    signature: "Signature",
    certificateId: "ID du certificat",
    courseVersion: "Version",
  },
};

export function buildCertificateMarkup(options: BuildCertificateMarkupOptions): string {
  const {
    studentName = "",
    courseName = "",
    courseVersion = "",
    completionDate = "",
    expiryDate = "",
    platformLogoUrl,
    signatureImageUrl,
    backgroundImageUrl,
    lang = "en",
    colorTheme = defaultCertificateRenderTheme,
    isDownload = false,
    certificateKind = CERTIFICATE_KIND.COURSE,
    certificateId = "",
  } = options;

  const t = certificateTranslations[lang];

  const resolveColor = (key: keyof CertificateRenderTheme) =>
    normalizeCertificateColor(colorTheme[key], defaultCertificateRenderTheme[key]);

  const safeTheme: CertificateRenderTheme = {
    titleColor: resolveColor("titleColor"),
    certifyTextColor: resolveColor("certifyTextColor"),
    nameColor: resolveColor("nameColor"),
    courseNameColor: resolveColor("courseNameColor"),
    bodyTextColor: resolveColor("bodyTextColor"),
    labelTextColor: resolveColor("labelTextColor"),
    lineColor: resolveColor("lineColor"),
    logoColor: resolveColor("logoColor"),
  };
  const backgroundStyle = [
    "position:relative;",
    backgroundImageUrl
      ? `background-image:url("${escapeCssUrl(backgroundImageUrl)}");background-size:100% 100%;background-position:center;background-repeat:no-repeat;`
      : "background-color:white;",
  ].join("");

  const logoMarkup = platformLogoUrl
    ? `<img src="${escapeHtml(platformLogoUrl)}" alt="Platform Logo" class="aspect-auto h-11" />`
    : `<div class="h-11" style="color:${escapeHtml(safeTheme.logoColor)};">${MENTINGO_LOGO_SVG}</div>`;

  const signatureImageMarkup = signatureImageUrl
    ? `<img src="${escapeHtml(signatureImageUrl)}" alt="${escapeHtml(t.signature)}" class="mb-2 h-20 w-full object-contain" style="display:block;margin-bottom:8px;height:5rem;width:100%;object-fit:contain;" />`
    : '<div class="mb-2 h-20 w-full" aria-hidden="true" style="margin-bottom:8px;height:5rem;width:100%;"></div>';
  const footerGapClass = expiryDate ? "gap-x-16" : "gap-x-52";
  const expiryDateMarkup = expiryDate
    ? `<div class="flex w-[280px] flex-col items-center">
        <p
          class="text-[18px] text-gray-600"
          style="color:${escapeHtml(safeTheme.bodyTextColor)};"
        >
          ${escapeHtml(expiryDate)}
        </p>
        <hr
          class="mx-auto mb-3 w-full"
          style="border-color:${escapeHtml(safeTheme.lineColor)};"
        />
        <p
          class="text-[18px] uppercase text-gray-800"
          style="color:${escapeHtml(safeTheme.labelTextColor)};"
        >
          ${escapeHtml(t.expiryDate)}
        </p>
      </div>`
    : "";
  const courseVersionMarkup = courseVersion
    ? `<p
        class="text-[16px] text-gray-600"
        style="color:${escapeHtml(safeTheme.bodyTextColor)};"
      >
        ${escapeHtml(t.courseVersion)} ${escapeHtml(courseVersion)}
      </p>`
    : "";
  const certificateIdMarkup = certificateId
    ? `<p
        class="text-center whitespace-nowrap"
        style="position:absolute;left:0;right:0;bottom:16px;font-size:12px;letter-spacing:.05em;opacity:.7;color:${escapeHtml(safeTheme.labelTextColor)};"
      >
        ${escapeHtml(t.certificateId)}: ${escapeHtml(certificateId)}
      </p>`
    : "";

  const certificateBodyMarkup = `<div
    class="flex h-full w-full flex-col items-center justify-center gap-y-12 px-14 py-12"
    style="${escapeHtml(backgroundStyle)}"
  >
    ${logoMarkup}
    <div class="flex flex-col items-center justify-center gap-y-4">
      <p
        class="text-[62px] font-black uppercase tracking-wider"
        style="color:${escapeHtml(safeTheme.titleColor)};"
      >
        ${escapeHtml(t.certificate)}
      </p>
      <p
        class="text-[17px] font-semibold uppercase tracking-[0.2em]"
        style="color:${escapeHtml(safeTheme.certifyTextColor)};"
      >
        ${escapeHtml(t.certifyThat)}
      </p>
    </div>

    <div class="flex flex-col items-center justify-center">
      <p
        class="mb-4 text-[44px] tracking-wider"
        style="color:${escapeHtml(safeTheme.nameColor)};"
      >
        ${escapeHtml(studentName)}
      </p>
      <p
        class="text-[18px] text-gray-600"
        style="color:${escapeHtml(safeTheme.bodyTextColor)};"
      >
        ${escapeHtml(t.successfulCompletion[certificateKind])}
      </p>
      <p
        class="text-[24px]"
        style="color:${escapeHtml(safeTheme.courseNameColor)};"
      >
        "${escapeHtml(courseName)}"
      </p>
      ${courseVersionMarkup}
      <p
        class="text-[18px] text-gray-600"
        style="color:${escapeHtml(safeTheme.bodyTextColor)};"
      >
        ${escapeHtml(t.confirmation)}
      </p>
    </div>

    <div class="flex items-end ${footerGapClass}">
      <div class="flex w-[280px] flex-col items-center">
        <p
          class="text-[18px] text-gray-600"
          style="color:${escapeHtml(safeTheme.bodyTextColor)};"
        >
          ${escapeHtml(completionDate)}
        </p>
        <hr
          class="mx-auto mb-3 w-full"
          style="border-color:${escapeHtml(safeTheme.lineColor)};"
        />
        <p
          class="text-[18px] uppercase text-gray-800"
          style="color:${escapeHtml(safeTheme.labelTextColor)};"
        >
          ${escapeHtml(t.date)}
        </p>
      </div>

      ${expiryDateMarkup}

      <div class="flex w-[280px] flex-col items-center">
        ${signatureImageMarkup}
        <hr
          class="mx-auto mb-3 w-full"
          style="border-color:${escapeHtml(safeTheme.lineColor)};"
        />
        <p
          class="text-[18px] uppercase text-gray-800"
          style="color:${escapeHtml(safeTheme.labelTextColor)};"
        >
          ${escapeHtml(t.signature)}
        </p>
      </div>
    </div>

    ${certificateIdMarkup}
  </div>`;

  if (!isDownload) return certificateBodyMarkup;

  return `<div class="mx-auto h-[210mm] w-[297mm] overflow-hidden">${certificateBodyMarkup}</div>`;
}

export type CertificateDocumentOptions = {
  lang?: SupportedLanguages;
  courseName?: string;
  studentName?: string;
};

// File systems cap names at 255 UTF-8 bytes; the slack leaves room for a browser " (1)" suffix.
const MAX_CERTIFICATE_FILENAME_BYTES = 200;
const CERTIFICATE_FILENAME_SEPARATOR = " - ";
const CERTIFICATE_FILENAME_EXTENSION = ".pdf";
const FALLBACK_CERTIFICATE_FILENAME = "certificate.pdf";

export function buildCertificateDocumentTitle({
  lang = "en",
  courseName = "",
}: CertificateDocumentOptions = {}): string {
  const { documentTitle } = certificateTranslations[lang];
  const trimmedCourseName = courseName.trim();

  return trimmedCourseName ? `${documentTitle} – ${trimmedCourseName}` : documentTitle;
}

const sanitizeFilenamePart = (part: string) =>
  part
    // Bidi controls are invisible and can make a name display a fake extension.
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[<>:"/\\|?*\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const utf8ByteLength = (text: string) => new TextEncoder().encode(text).length;

const truncateFilenamePart = (part: string, maxBytes: number) => {
  let truncatedPart = "";
  let byteLength = 0;

  for (const codePoint of part) {
    byteLength += utf8ByteLength(codePoint);
    if (byteLength > maxBytes) break;
    truncatedPart += codePoint;
  }

  return truncatedPart.replace(/[\s.\-–]+$/, "");
};

const joinFilenameParts = (parts: string[]) =>
  parts.filter(Boolean).join(CERTIFICATE_FILENAME_SEPARATOR);

export function buildCertificatePdfFilename({
  lang = "en",
  courseName = "",
  studentName = "",
}: CertificateDocumentOptions = {}): string {
  const translatedWord = sanitizeFilenamePart(certificateTranslations[lang].fileName);
  const learnerName = sanitizeFilenamePart(studentName);
  // Only the course name is shortened, so the translated word and the learner name always survive.
  const courseBudget =
    MAX_CERTIFICATE_FILENAME_BYTES -
    utf8ByteLength(
      `${joinFilenameParts([translatedWord, learnerName])}${CERTIFICATE_FILENAME_SEPARATOR}${CERTIFICATE_FILENAME_EXTENSION}`,
    );
  const coursePart = truncateFilenamePart(sanitizeFilenamePart(courseName), courseBudget);
  // Safety net for a learner name that alone exceeds the limit.
  const baseName = truncateFilenamePart(
    joinFilenameParts([translatedWord, coursePart, learnerName]),
    MAX_CERTIFICATE_FILENAME_BYTES - utf8ByteLength(CERTIFICATE_FILENAME_EXTENSION),
  );

  return `${baseName}${CERTIFICATE_FILENAME_EXTENSION}`;
}

// Letters that NFD does not split into an ASCII base letter plus a combining mark.
const NON_DECOMPOSING_LETTERS: Record<string, string> = {
  Ł: "L",
  ł: "l",
  ß: "ss",
  Ø: "O",
  ø: "o",
  Đ: "D",
  đ: "d",
  Æ: "AE",
  æ: "ae",
  Œ: "OE",
  œ: "oe",
};
const NON_DECOMPOSING_LETTER_PATTERN = new RegExp(
  `[${Object.keys(NON_DECOMPOSING_LETTERS).join("")}]`,
  "g",
);

const toAsciiFilenamePart = (part: string) =>
  part
    .normalize("NFD")
    .replace(NON_DECOMPOSING_LETTER_PATTERN, (letter) => NON_DECOMPOSING_LETTERS[letter] ?? "")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/["\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const toAsciiCertificateFilename = (filename: string) => {
  const asciiBaseName = filename
    .replace(/\.pdf$/i, "")
    .split(CERTIFICATE_FILENAME_SEPARATOR)
    .map(toAsciiFilenamePart)
    .filter(Boolean)
    .join(CERTIFICATE_FILENAME_SEPARATOR);

  return /[a-z0-9]/i.test(asciiBaseName)
    ? `${asciiBaseName}${CERTIFICATE_FILENAME_EXTENSION}`
    : FALLBACK_CERTIFICATE_FILENAME;
};

// RFC 5987 attr-char excludes the sub-delims that encodeURIComponent leaves unescaped.
const encodeRfc5987Value = (value: string) =>
  encodeURIComponent(value).replace(
    /['()*!]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export function buildCertificateContentDisposition(filename: string): string {
  return `attachment; filename="${toAsciiCertificateFilename(filename)}"; filename*=UTF-8''${encodeRfc5987Value(filename)}`;
}

export function buildCertificateHtmlDocument(
  html: string,
  options: CertificateDocumentOptions = {},
): string {
  // Chromium copies <html lang> and <title> into the PDF /Lang and /Title entries.
  return `<!DOCTYPE html>
<html lang="${options.lang ?? "en"}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      html, body {
        width: 297mm;
        height: 210mm;
        overflow: hidden;
        background-color: white;
      }
      body > * {
        width: 297mm;
        height: 210mm;
        transform-origin: top left;
      }
    </style>
    <title>${escapeHtml(buildCertificateDocumentTitle(options))}</title>
    <style>${CERTIFICATE_STYLES}</style>
    ${CERTIFICATE_CONTENT_SECURITY_POLICY}
  </head>
  <body>
    ${html}
  </body>
</html>`;
}

/** The Mentingo wordmark, shown wherever a tenant has not uploaded its own logo. */
export const MENTINGO_LOGO_SVG = `<svg viewBox="0 0 366 80" fill="none" xmlns="http://www.w3.org/2000/svg" style="height:100%;width:auto;display:block;"><path d="M41.2045 26.686C35.1989 26.686 30.3109 29.4993 28.0114 34.914C25.6412 29.5058 20.7468 26.686 14.8182 26.686C6.37177 26.686 0 31.9465 0 42.84V64.2546H4.9651V42.84C4.9651 35.0617 9.26219 31.2785 15.1908 31.2785C21.1193 31.2785 25.5641 35.203 25.5641 42.84V64.2546H30.5292V42.84C30.5292 35.2094 34.9034 31.2785 40.832 31.2785C46.7606 31.2785 51.0576 35.0553 51.0576 42.84V64.2546H56.0227V42.84C56.0227 31.9465 49.651 26.686 41.2045 26.686Z" fill="#292929"/><path d="M73.7249 29.2379C63.7112 35.0187 60.7308 46.1498 66.2868 55.7844C71.8429 65.4126 82.9806 68.3994 92.9943 62.6186C100.375 58.3537 103.927 51.1727 102.995 43.921L98.3127 46.6252C98.3705 51.4682 95.7113 55.7459 90.7013 58.6363C83.578 62.7471 75.9344 60.9165 71.541 54.6411L101.126 37.5558L100.31 36.1427C94.7543 26.5145 83.745 23.4571 73.7313 29.2379H73.7249ZM69.4342 50.7038C66.8007 43.921 69.4085 37.0291 76.0243 33.2074C82.6402 29.3856 89.6735 30.4583 94.401 36.2904L69.4342 50.7038Z" fill="#292929"/><path d="M128.649 26.686C117.833 26.686 110.568 32.9871 110.568 45.1395V64.261H115.533V45.1395C115.533 36.0958 120.723 31.285 128.649 31.285C136.575 31.285 141.765 36.1023 141.765 45.1395V64.261H146.73V45.1395C146.73 32.9871 139.466 26.686 128.649 26.686Z" fill="#292929"/><path d="M179.63 50.7748C179.63 57.5191 175.853 60.6278 170.22 60.6278C164.587 60.6278 160.81 57.442 160.81 50.7748V32.1736H182.372V27.6518H160.81V14.6836H155.845V50.7748C155.845 60.4094 161.696 65.2267 170.22 65.2267C178.743 65.2267 184.447 60.4094 184.447 50.7748V49.9591H179.63V50.7748Z" fill="#292929"/><path d="M227.431 26.686C216.614 26.686 209.35 32.9871 209.35 45.1395V64.261H214.315V45.1395C214.315 36.0958 219.505 31.285 227.431 31.285C235.357 31.285 240.547 36.1023 240.547 45.1395V64.261H245.512V45.1395C245.512 32.9871 238.247 26.686 227.431 26.686Z" fill="#292929"/><path d="M319.841 26.686C308.279 26.686 300.128 34.8369 300.128 45.9552C300.128 57.0736 308.279 65.2245 319.841 65.2245C331.403 65.2245 339.553 57.0736 339.553 45.9552C339.553 34.8369 331.403 26.686 319.841 26.686ZM319.841 60.6255C311.099 60.6255 305.17 54.4016 305.17 45.9552C305.17 37.5089 311.099 31.285 319.841 31.285C328.583 31.285 334.511 37.5089 334.511 45.9552C334.511 54.4016 328.583 60.6255 319.841 60.6255Z" fill="#292929"/><path d="M272.817 26.686C261.255 26.686 253.104 34.8369 253.104 45.9552C253.104 57.0736 261.255 65.2245 272.817 65.2245C284.379 65.2245 292.53 57.0736 292.53 45.9552C292.53 34.8369 284.379 26.686 272.817 26.686ZM272.817 60.6255C264.075 60.6255 258.146 54.4016 258.146 45.9552C258.146 37.5089 264.075 31.285 272.817 31.285C281.559 31.285 287.487 37.5089 287.487 45.9552C287.487 54.4016 281.559 60.6255 272.817 60.6255Z" fill="#292929"/><path d="M272.817 75.034C267.852 75.034 263.234 73.5374 259.393 70.9746L256.643 75.1111C261.275 78.2006 266.837 79.999 272.817 79.999C278.797 79.999 284.359 78.1941 288.99 75.1111L286.241 70.9746C282.4 73.5374 277.782 75.034 272.817 75.034Z" fill="#292929"/><path d="M192.598 26.6894C192.598 24.5376 194.23 22.9126 196.375 22.9126C198.521 22.9126 200.152 24.5441 200.152 26.6894C200.152 28.8347 198.521 30.4661 196.375 30.4661C194.23 30.4661 192.598 28.8347 192.598 26.6894Z" fill="#292929"/><path d="M196.381 36.8942C195.534 36.8942 194.718 36.785 193.934 36.5988V64.2694H198.899V36.5859C198.096 36.7851 197.255 36.9007 196.381 36.9007V36.8942Z" fill="#292929"/><path d="M272.823 31.2612V26.6944H290.16C290.16 29.2187 288.111 31.2612 285.593 31.2612H272.823Z" fill="#292929"/><path d="M350.993 34.3951C350.993 25.9488 356.922 19.7248 365.664 19.7248V15.1323C354.102 15.1323 345.951 23.2832 345.951 34.4015H350.993V34.3951Z" fill="#4796FD"/><path d="M331.223 19.7257C339.669 19.7257 345.893 25.6542 345.893 34.396H350.486C350.486 22.8345 342.335 14.6836 331.216 14.6836V19.7257H331.223Z" fill="#4796FD"/><path d="M365.664 14.6771C357.217 14.6771 350.993 8.74864 350.993 0.00683594H346.401C346.401 11.5684 354.551 19.7192 365.67 19.7192V14.6771H365.664Z" fill="#4796FD"/><path d="M345.893 0.00640974C345.893 8.45275 339.964 14.6767 331.222 14.6767V19.2692C342.784 19.2692 350.935 11.1183 350.935 0H345.893V0.00640974Z" fill="#4796FD"/></svg>`;
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCssUrl(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[\u0000-\u001f\u007f]/g, "");
}

export function normalizeCertificateColor(
  value: string | null | undefined,
  fallback = "#1f2937",
): string {
  return value && /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)
    ? value
    : fallback;
}

export const CERTIFICATE_CONTENT_SECURITY_POLICY = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data: blob:; frame-src 'none'; base-uri 'none'; form-action 'none'" />`;

export const CERTIFICATE_STYLES = `
  *, ::before, ::after { box-sizing: border-box; margin: 0; padding: 0; border: 0 solid; }
  html { line-height: 1.5; font-family: ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"; -webkit-text-size-adjust: 100%; }
  img, svg { display: block; vertical-align: middle; }
  img { max-width: 100%; height: auto; }
  hr { height: 0; color: inherit; border-top-width: 1px; }
  .flex { display: flex; }
  .flex-col { flex-direction: column; }
  .items-center { align-items: center; }
  .items-end { align-items: flex-end; }
  .justify-center { justify-content: center; }
  .h-full { height: 100%; }
  .w-full { width: 100%; }
  .h-11 { height: 2.75rem; }
  .h-16 { height: 4rem; }
  .h-20 { height: 5rem; }
  .w-\\[280px\\] { width: 280px; }
  .h-\\[210mm\\] { height: 210mm; }
  .w-\\[297mm\\] { width: 297mm; }
  .aspect-auto { aspect-ratio: auto; }
  .object-contain { object-fit: contain; }
  .mx-auto { margin-inline: auto; }
  .mb-2 { margin-bottom: .5rem; }
  .mb-3 { margin-bottom: .75rem; }
  .mb-4 { margin-bottom: 1rem; }
  .mt-2 { margin-top: .5rem; }
  .px-14 { padding-inline: 3.5rem; }
  .py-12 { padding-block: 3rem; }
  .gap-y-4 { row-gap: 1rem; }
  .gap-y-10 { row-gap: 2.5rem; }
  .gap-y-12 { row-gap: 3rem; }
  .gap-x-12 { column-gap: 3rem; }
  .gap-x-16 { column-gap: 4rem; }
  .gap-x-52 { column-gap: 13rem; }
  .text-\\[16px\\] { font-size: 16px; }
  .text-\\[17px\\] { font-size: 17px; }
  .text-\\[18px\\] { font-size: 18px; }
  .text-\\[24px\\] { font-size: 24px; }
  .text-\\[44px\\] { font-size: 44px; }
  .text-\\[62px\\] { font-size: 62px; }
  .font-black { font-weight: 900; }
  .font-semibold { font-weight: 600; }
  .uppercase { text-transform: uppercase; }
  .tracking-wider { letter-spacing: .05em; }
  .tracking-\\[0\\.2em\\] { letter-spacing: .2em; }
  .text-gray-600 { color: #4b5563; }
  .text-gray-800 { color: #1f2937; }
  .text-center { text-align: center; }
  .whitespace-nowrap { white-space: nowrap; }
  .overflow-hidden { overflow: hidden; }
`;
