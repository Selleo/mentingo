import { BunnyStreamService } from "src/bunny/bunnyStream.service";

import type { Provider } from "@nestjs/common";

export type BunnyStreamServiceDouble = {
  isConfigured: jest.Mock;
  createVideo: jest.Mock;
  getTusUploadConfig: jest.Mock;
  validateWebhookSignature: jest.Mock;
  getUrl: jest.Mock;
  getVideo: jest.Mock;
  getThumbnailUrl: jest.Mock;
  delete: jest.Mock;
};

export const createBunnyStreamServiceDouble = (): BunnyStreamServiceDouble => ({
  isConfigured: jest.fn(),
  createVideo: jest.fn(),
  getTusUploadConfig: jest.fn(),
  validateWebhookSignature: jest.fn(),
  getUrl: jest.fn(),
  getVideo: jest.fn(),
  getThumbnailUrl: jest.fn(),
  delete: jest.fn(),
});

export const provideBunnyStreamServiceDouble = (
  bunnyStreamServiceDouble: BunnyStreamServiceDouble,
): Provider => ({
  provide: BunnyStreamService,
  useValue: bunnyStreamServiceDouble,
});

/** Resets every stubbed call to an unconfigured library, so video uploads fall back to storage. */
export function resetBunnyStreamServiceDouble(bunnyStreamServiceDouble: BunnyStreamServiceDouble) {
  Object.values(bunnyStreamServiceDouble).forEach((stubbedMethod) => stubbedMethod.mockReset());

  bunnyStreamServiceDouble.isConfigured.mockResolvedValue(false);
  bunnyStreamServiceDouble.validateWebhookSignature.mockResolvedValue(false);
  bunnyStreamServiceDouble.getVideo.mockImplementation(async (guid: string) => ({ guid }));
  bunnyStreamServiceDouble.delete.mockResolvedValue({ success: true });
}
