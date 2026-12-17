import type { LearningPathCertificateRepository } from "../repositories/learning-path-certificate.repository";

export type LearningPathCertificateShareRecord = NonNullable<
  Awaited<ReturnType<LearningPathCertificateRepository["findPublicLearningPathCertificateById"]>>
>;

export type LearningPathCertificateRenderRecord = NonNullable<
  Awaited<ReturnType<LearningPathCertificateRepository["findLearningPathCertificateByIdForRender"]>>
>;
