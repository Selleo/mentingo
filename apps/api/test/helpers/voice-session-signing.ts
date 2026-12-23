import type { InstallationSigningService } from "src/integration/installation-signing.service";

export function createUnregisteredVoiceSigner() {
  const signer: Pick<InstallationSigningService, "signVoiceSession"> = {
    signVoiceSession: async () => undefined,
  };
  return signer as InstallationSigningService;
}
