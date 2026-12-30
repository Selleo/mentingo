export interface CertificateType {
  id: string;
  userId: string;
  courseId?: string;
  learningPathId?: string;
  courseTitle?: string | null;
  courseVersionNumber?: string | null;
  completionDate?: string | null;
  fullName?: string | null;
  certificateSignatureUrl?: string | null;
  certificateFontColor?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface CertificatesResponse {
  data: CertificateType[];
  pagination: {
    totalItems: number;
    page: number;
    perPage: number;
  };
  appliedFilters?: object;
}
export interface UpdateHasCertificateBody {
  hasCertificate: boolean;
}
