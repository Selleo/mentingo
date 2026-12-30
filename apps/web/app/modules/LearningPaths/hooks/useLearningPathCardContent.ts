import { useEffect, useRef, useState } from "react";

import { useLearningPath } from "~/api/queries/useLearningPaths";

import type { LearningPathListItem } from "../components/learningPaths.types";
import type { SupportedLanguages } from "@repo/shared";
import type { UpdateLearningPathBody } from "~/api/generated-api";

type UseLearningPathCardContentOptions = {
  learningPath: LearningPathListItem;
  canEdit: boolean;
  currentLanguage: SupportedLanguages;
  selectedLanguage: SupportedLanguages;
  onUpdate: (data: UpdateLearningPathBody) => Promise<void>;
};

/** Localized card texts and cover, shown right away while an edit is being saved. */
export function useLearningPathCardContent({
  learningPath,
  canEdit,
  currentLanguage,
  selectedLanguage,
  onUpdate,
}: UseLearningPathCardContentOptions) {
  const { data: localizedLearningPathResponse } = useLearningPath(
    learningPath.id,
    { language: selectedLanguage },
    { enabled: canEdit && selectedLanguage !== currentLanguage },
  );
  const localizedLearningPath = localizedLearningPathResponse?.data ?? learningPath;

  const [optimisticText, setOptimisticText] = useState({
    language: selectedLanguage,
    title: learningPath.title,
    description: learningPath.description,
  });
  const { title, description } =
    optimisticText.language === selectedLanguage ? optimisticText : localizedLearningPath;

  const [coverUrl, setCoverUrl] = useState(learningPath.thumbnailReference);
  const pendingCoverUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setOptimisticText({
      language: selectedLanguage,
      title: localizedLearningPath.title,
      description: localizedLearningPath.description,
    });
  }, [localizedLearningPath.description, localizedLearningPath.title, selectedLanguage]);

  useEffect(() => {
    if (pendingCoverUrlRef.current) {
      URL.revokeObjectURL(pendingCoverUrlRef.current);
      pendingCoverUrlRef.current = null;
    }
    setCoverUrl(localizedLearningPath.thumbnailReference);
  }, [localizedLearningPath.thumbnailReference]);

  const updateCover = async (file: File) => {
    const previousCoverUrl = coverUrl;
    const nextCoverUrl = URL.createObjectURL(file);
    pendingCoverUrlRef.current = nextCoverUrl;
    setCoverUrl(nextCoverUrl);

    try {
      await onUpdate({ thumbnail: file });
    } catch {
      URL.revokeObjectURL(nextCoverUrl);
      if (pendingCoverUrlRef.current === nextCoverUrl) pendingCoverUrlRef.current = null;
      setCoverUrl(previousCoverUrl);
    }
  };

  const updateText = async (data: Pick<UpdateLearningPathBody, "title" | "description">) => {
    const previousText = optimisticText;
    setOptimisticText({
      language: selectedLanguage,
      title: data.title ?? title,
      description: data.description ?? description,
    });

    try {
      await onUpdate({ ...data, language: selectedLanguage });
    } catch (error) {
      setOptimisticText(previousText);
      throw error;
    }
  };

  return { localizedLearningPath, title, description, coverUrl, updateCover, updateText };
}
