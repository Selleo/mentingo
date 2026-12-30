import { Type, type Static } from "@sinclair/typebox";

const translation = Type.Union([Type.String(), Type.Null()]);
const translatedCue = Type.Object(
  {
    id: Type.Integer(),
    pl: translation,
    en: translation,
  },
  { additionalProperties: false },
);
export const videoCaptionTranslationSchema = Type.Object(
  {
    cues: Type.Array(translatedCue),
  },
  { additionalProperties: false },
);

export type TranslatedCue = Static<typeof translatedCue>;
