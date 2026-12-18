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
import { eq } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB_ADMIN } from "src/storage/db/db.providers";
import { voiceControlOrigins, voiceSigningKeys } from "src/storage/schema";

import { toPluginOrigin } from "./utils/integration-plugin-origin.utils";
import { VOICE_INSTALLATION_SLOT as slot } from "./voice-installation.constants";

import type { VoiceSessionAuth } from "@mentingo/luma-sdk";

const VOICE_SIGNING_KEY_AAD = Buffer.from(slot);
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_FORMAT = { format: "der", type: "pkcs8" } as const;

@Injectable()
export class VoiceSigningService {
  constructor(@Inject(DB_ADMIN) private readonly database: DatabasePg) {}

  #cachedIdentity?: ReturnType<VoiceSigningService["decryptIdentity"]>;

  private masterKey() {
    return Buffer.from(requireDefined(process.env.MASTER_KEY, "Missing encryption key"), "base64");
  }

  private generateEncryptedPrivateKey() {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.masterKey(), iv);
    cipher.setAAD(VOICE_SIGNING_KEY_AAD);
    const key = generateKeyPairSync("ed25519").privateKey.export(KEY_FORMAT);
    const encrypted = Buffer.concat([cipher.update(key), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
  }

  private decryptPrivateKey(encryptedPrivateKey: string) {
    const bytes = Buffer.from(encryptedPrivateKey, "base64");
    const keyOffset = IV_BYTES + TAG_BYTES;
    const decipher = createDecipheriv("aes-256-gcm", this.masterKey(), bytes.subarray(0, IV_BYTES));
    decipher.setAAD(VOICE_SIGNING_KEY_AAD);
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
      throw new Error("Invalid Voice key");
    const keyId = createHash("sha256")
      .update(Buffer.from(publicKey, "base64url"))
      .digest("base64url");
    return { encryptedPrivateKey, privateKey, publicKey, keyId };
  }

  private async readEncryptedKey() {
    const [stored] = await this.database
      .select()
      .from(voiceSigningKeys)
      .where(eq(voiceSigningKeys.slot, slot));
    return stored?.encryptedPrivateKey;
  }

  private async getOrCreateIdentity(encryptedPrivateKey: string | null | undefined) {
    if (encryptedPrivateKey == null) {
      // Only the winning insert is authoritative across replicas.
      await this.database
        .insert(voiceSigningKeys)
        .values({ slot, encryptedPrivateKey: this.generateEncryptedPrivateKey() })
        .onConflictDoNothing();
      encryptedPrivateKey = await this.readEncryptedKey();
      if (!encryptedPrivateKey) throw new Error("Missing Voice signing key");
    }
    if (this.#cachedIdentity?.encryptedPrivateKey !== encryptedPrivateKey) {
      this.#cachedIdentity = this.decryptIdentity(encryptedPrivateKey);
    }
    return this.#cachedIdentity;
  }

  async discovery() {
    const { keyId, publicKey } = await this.getOrCreateIdentity(await this.readEncryptedKey());
    return { version: 1, algorithm: "Ed25519", keyId, publicKey };
  }

  // Read the pin and key together so each replica observes rotation on its next request.
  private async installation() {
    const [pin] = await this.database
      .select({
        origin: voiceControlOrigins.origin,
        encryptedPrivateKey: voiceSigningKeys.encryptedPrivateKey,
      })
      .from(voiceControlOrigins)
      .leftJoin(voiceSigningKeys, eq(voiceSigningKeys.slot, voiceControlOrigins.slot))
      .where(eq(voiceControlOrigins.slot, slot));
    return pin;
  }

  async register(destination: string) {
    const origin = await toPluginOrigin(destination);
    const identity = await this.discovery();
    // Concurrent first registrations converge on one installation-wide destination.
    await this.database.insert(voiceControlOrigins).values({ slot, origin }).onConflictDoNothing();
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

  async session(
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

  async admin(tenant: string, action: "capacity" | "summary" | "requests", body: string) {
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
