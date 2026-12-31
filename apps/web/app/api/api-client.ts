import { API } from "./generated-api";
import {
  API_ERROR_MESSAGE_KEYS,
  hasApiErrorMessage,
  isExpiredMfaChallenge,
  redirectToLoginAfterMfaExpiry,
  redirectToMfaVerification,
  redirectToSignInRestrictedPage,
  redirectToTenantInactivePage,
  showMissingPermissionToast,
  translateRateLimitMessage,
} from "./utils/apiErrorResponses";
import { endDraftWriteOf, retryWriteInDraft, sendWritesToDraft } from "./utils/courseDraftRequests";
import {
  canRetryWithRefreshedTokens,
  retryWithRefreshedTokens,
} from "./utils/refreshTokensAndRetry";
import { resolveApiBaseUrl } from "./utils/resolveApiBaseUrl";

import type { ApiError } from "./types";

const baseURL = resolveApiBaseUrl();

export const ApiClient = new API({
  baseURL,
  secure: true,
  withCredentials: true,
});

ApiClient.instance.interceptors.request.use(sendWritesToDraft);

ApiClient.instance.interceptors.response.use(
  (response) => {
    endDraftWriteOf(response.config);
    return response;
  },
  async (error: ApiError) => {
    endDraftWriteOf(error.config);
    const draftRetry = await retryWriteInDraft(error, ApiClient.instance);
    if (draftRetry) return draftRetry;

    if (hasApiErrorMessage(error, 429, API_ERROR_MESSAGE_KEYS.TOO_MANY_REQUESTS)) {
      translateRateLimitMessage(error);
    }

    if (hasApiErrorMessage(error, 403, API_ERROR_MESSAGE_KEYS.TENANT_INACTIVE)) {
      redirectToTenantInactivePage();
    }

    if (hasApiErrorMessage(error, 403, API_ERROR_MESSAGE_KEYS.USER_LIMIT_EXCEEDED)) {
      redirectToSignInRestrictedPage();

      return Promise.reject(error);
    }

    if (hasApiErrorMessage(error, 403, API_ERROR_MESSAGE_KEYS.MFA_REQUIRED)) {
      redirectToMfaVerification(error);

      return Promise.reject(error);
    }

    if (isExpiredMfaChallenge(error)) {
      redirectToLoginAfterMfaExpiry();

      return Promise.reject(error);
    }

    if (canRetryWithRefreshedTokens(error)) {
      return retryWithRefreshedTokens(error, ApiClient.instance, () =>
        ApiClient.api.authControllerRefreshTokens(),
      );
    }

    if (hasApiErrorMessage(error, 403, API_ERROR_MESSAGE_KEYS.MISSING_PERMISSION)) {
      showMissingPermissionToast();
    }

    return Promise.reject(error);
  },
);
