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

const aad = Buffer.from(slot);

@Injectable()
export class VoiceSigningService {
  constructor(@Inject(DB_ADMIN) private readonly database: DatabasePg) {}

  // All replicas share this installation. Only the winning insert becomes authoritative.
  private async privateKey() {
    const read = async () =>
      (
        await this.database.select().from(voiceSigningKeys).where(eq(voiceSigningKeys.slot, slot))
      )[0];
    const master = Buffer.from(
      requireDefined(process.env.MASTER_KEY, "Missing encryption key"),
      "base64",
    );
    let stored = await read();
    if (!stored) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", master, iv);
      cipher.setAAD(aad);
      const key = generateKeyPairSync("ed25519").privateKey.export({
        format: "der",
        type: "pkcs8",
      });
      const encrypted = Buffer.concat([cipher.update(key), cipher.final()]);
      const encryptedPrivateKey = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
        "base64",
      );
      await this.database
        .insert(voiceSigningKeys)
        .values({ slot, encryptedPrivateKey })
        .onConflictDoNothing();
      stored = await read();
    }
    if (!stored) throw new Error("Missing Voice signing key");
    const bytes = Buffer.from(stored.encryptedPrivateKey, "base64");
    const decipher = createDecipheriv("aes-256-gcm", master, bytes.subarray(0, 12));
    decipher.setAAD(aad);
    decipher.setAuthTag(bytes.subarray(12, 28));
    return createPrivateKey({
      key: Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]),
      format: "der",
      type: "pkcs8",
    });
  }

  private async identity() {
    const privateKey = await this.privateKey();
    const publicKey = createPublicKey(privateKey).export({ format: "jwk" }).x;
    if (!publicKey || privateKey.asymmetricKeyType !== "ed25519")
      throw new Error("Invalid Voice key");
    const keyId = createHash("sha256")
      .update(Buffer.from(publicKey, "base64url"))
      .digest("base64url");
    return { privateKey, publicKey, keyId };
  }

  async discovery() {
    const { keyId, publicKey } = await this.identity();
    return { version: 1, algorithm: "Ed25519", keyId, publicKey };
  }

  private async origin() {
    const [pin] = await this.database
      .select()
      .from(voiceControlOrigins)
      .where(eq(voiceControlOrigins.slot, slot));
    return pin?.origin;
  }

  async register(destination: string) {
    const origin = await toPluginOrigin(destination);
    const identity = await this.discovery();
    // Concurrent first registrations converge on one installation-wide destination.
    await this.database.insert(voiceControlOrigins).values({ slot, origin }).onConflictDoNothing();
    if ((await this.origin()) !== origin) {
      throw new ConflictException("Mission Control origin change requires operator approval");
    }
    return identity;
  }

  private async proof(origin: string, purpose: string, fields: string[]) {
    const { keyId, privateKey } = await this.identity();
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
    const origin = await this.origin();
    if (!origin) return;
    const { timestamp, proof } = await this.proof(origin, "voice-start:v1", [
      tenant,
      user,
      session,
    ]);
    return { voiceTimestamp: timestamp, voiceProof: proof };
  }

  async admin(tenant: string, action: "capacity" | "summary" | "requests", body: string) {
    const origin = await this.origin();
    if (!origin) return;
    const method = action === "summary" ? "GET" : "POST";
    const path = "/voice/v1/core/" + encodeURIComponent(tenant) + "/" + action;
    const digest = createHash("sha256").update(body).digest("hex");
    const { proof, timestamp, keyId } = await this.proof(origin, "voice-" + action + ":v1", [
      tenant,
      method,
      path,
      digest,
    ]);
    return {
      origin,
      keyId,
      method,
      path,
      headers: { "X-Voice-Proof": proof, "X-Voice-Timestamp": String(timestamp) },
    };
  }
}
