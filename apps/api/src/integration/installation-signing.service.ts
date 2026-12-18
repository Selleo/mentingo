import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
} from "node:crypto";

import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { requireDefined } from "@repo/shared";
import { isNull } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB_ADMIN } from "src/storage/db/db.providers";
import { installationSettings } from "src/storage/schema";

import { toPluginOrigin } from "./utils/integration-plugin-origin.utils";

import type { VoiceSessionAuth } from "@mentingo/luma-sdk";

// Keep the encryption context stable independently of how the key is stored.
const INSTALLATION_SIGNING_KEY_AAD = Buffer.from("voice-installation:v1");
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_FORMAT = { format: "der", type: "pkcs8" } as const;

@Injectable()
export class InstallationSigningService {
  constructor(@Inject(DB_ADMIN) private readonly database: DatabasePg) {}

  #cachedIdentity?: ReturnType<InstallationSigningService["decryptIdentity"]>;

  private masterKey() {
    return Buffer.from(requireDefined(process.env.MASTER_KEY, "Missing encryption key"), "base64");
  }

  private generateEncryptedPrivateKey() {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.masterKey(), iv);
    cipher.setAAD(INSTALLATION_SIGNING_KEY_AAD);
    const key = generateKeyPairSync("ed25519").privateKey.export(KEY_FORMAT);
    const encrypted = Buffer.concat([cipher.update(key), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
  }

  private decryptPrivateKey(encryptedPrivateKey: string) {
    const bytes = Buffer.from(encryptedPrivateKey, "base64");
    const keyOffset = IV_BYTES + TAG_BYTES;
    const decipher = createDecipheriv("aes-256-gcm", this.masterKey(), bytes.subarray(0, IV_BYTES));
    decipher.setAAD(INSTALLATION_SIGNING_KEY_AAD);
    decipher.setAuthTag(bytes.subarray(IV_BYTES, keyOffset));
    return createPrivateKey({
      key: Buffer.concat([decipher.update(bytes.subarray(keyOffset)), decipher.final()]),
      ...KEY_FORMAT,
    });
  }

  private decryptIdentity(encryptedPrivateKey: string) {
    const privateKey = this.decryptPrivateKey(encryptedPrivateKey);
    const publicKey = createPublicKey(privateKey).export({ format: "jwk" }).x;
    if (!publicKey || privateKey.asymmetricKeyType !== "ed25519")
      throw new Error("Invalid installation signing key");
    const keyId = createHash("sha256")
      .update(Buffer.from(publicKey, "base64url"))
      .digest("base64url");
    return { encryptedPrivateKey, privateKey, publicKey, keyId };
  }

  private async settings() {
    const [settings] = await this.database
      .select({
        origin: installationSettings.missionControlOrigin,
        encryptedPrivateKey: installationSettings.encryptedSigningKey,
      })
      .from(installationSettings)
      .limit(1);
    return settings;
  }

  private async getOrCreateIdentity(encryptedPrivateKey: string | null | undefined) {
    if (encryptedPrivateKey == null) {
      // Initialize only the missing key. A concurrent registration must keep the winner.
      const encryptedSigningKey = this.generateEncryptedPrivateKey();
      await this.database
        .insert(installationSettings)
        .values({ encryptedSigningKey })
        .onConflictDoUpdate({
          target: installationSettings.singleton,
          set: { encryptedSigningKey },
          setWhere: isNull(installationSettings.encryptedSigningKey),
        });
      encryptedPrivateKey = (await this.settings())?.encryptedPrivateKey;
      if (!encryptedPrivateKey) throw new Error("Missing installation signing key");
    }
    if (this.#cachedIdentity?.encryptedPrivateKey !== encryptedPrivateKey) {
      this.#cachedIdentity = this.decryptIdentity(encryptedPrivateKey);
    }
    return this.#cachedIdentity;
  }

  async discovery() {
    const { keyId, publicKey } = await this.getOrCreateIdentity(
      (await this.settings())?.encryptedPrivateKey,
    );
    return { version: 1, algorithm: "Ed25519", keyId, publicKey };
  }

  private async installation() {
    const settings = await this.settings();
    if (!settings?.origin) return;
    return { origin: settings.origin, encryptedPrivateKey: settings.encryptedPrivateKey };
  }

  async register(destination: string) {
    const origin = await toPluginOrigin(destination);
    const identity = await this.discovery();
    await this.database
      .update(installationSettings)
      .set({ missionControlOrigin: origin })
      .where(isNull(installationSettings.missionControlOrigin));
    if ((await this.installation())?.origin !== origin) {
      throw new ConflictException("Mission Control origin change requires operator approval");
    }
    return identity;
  }

  private async proof(
    { origin, encryptedPrivateKey }: { origin: string; encryptedPrivateKey: string | null },
    purpose: string,
    fields: string[],
  ) {
    const { keyId, privateKey } = await this.getOrCreateIdentity(encryptedPrivateKey);
    const timestamp = Date.now();
    const nonce = randomBytes(16).toString("base64url");
    const data = JSON.stringify([purpose, origin, keyId, ...fields, timestamp, nonce]);
    const signature = sign(null, Buffer.from(data), privateKey).toString("base64url");
    return { timestamp, keyId, proof: ["v1", keyId, nonce, signature].join(".") };
  }

  async signVoiceSession(
    tenant: string,
    user: string,
    session: string,
  ): Promise<VoiceSessionAuth | undefined> {
    const installation = await this.installation();
    if (!installation) return;
    const { timestamp, proof } = await this.proof(installation, "voice-start:v1", [
      tenant,
      user,
      session,
    ]);
    return { voiceTimestamp: timestamp, voiceProof: proof };
  }

  async signVoiceAdminRequest(
    tenant: string,
    action: "capacity" | "summary" | "requests",
    body: string,
  ) {
    const installation = await this.installation();
    if (!installation) return;
    const method = action === "summary" ? "GET" : "POST";
    const path = "/voice/v1/core/" + encodeURIComponent(tenant) + "/" + action;
    const digest = createHash("sha256").update(body).digest("hex");
    const { proof, timestamp, keyId } = await this.proof(installation, "voice-" + action + ":v1", [
      tenant,
      method,
      path,
      digest,
    ]);
    return {
      origin: installation.origin,
      keyId,
      method,
      path,
      headers: { "X-Voice-Proof": proof, "X-Voice-Timestamp": String(timestamp) },
    };
  }
}
