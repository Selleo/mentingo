const VAD_WEB_VERSION = "0.0.30";
const ONNX_RUNTIME_WEB_VERSION = "1.24.3";

/** The browser loads the voice detection model from here, and the page's CSP allows exactly these. */
export const VOICE_DETECTION_ASSET_URLS = {
  VAD: `https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@${VAD_WEB_VERSION}/dist/`,
  ONNX_RUNTIME: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ONNX_RUNTIME_WEB_VERSION}/dist/`,
} as const;
