import crypto from "node:crypto";

import { Injectable } from "@nestjs/common";

import { decryptWithAesGcm, encryptWithAesGcm } from "src/common/utils/aesGcm";

import type { EncryptedCalendarRefreshToken } from "../types/calendar-connection.types";
import type { EncryptedCalendarSecret } from "../types/calendar-secret.types";

@Injectable()
export class CalendarTokenEncryptionService {
  private readonly keyEncryptionKey: Buffer;

  constructor() {
    this.keyEncryptionKey = Buffer.from(process.env.MASTER_KEY ?? "", "base64");

    if (this.keyEncryptionKey.length !== 32) {
      throw new Error("MASTER_KEY must be a base64-encoded 32-byte key");
    }
  }

  encrypt(refreshToken: string): EncryptedCalendarRefreshToken {
    const secret = this.encryptSecret(refreshToken);

    return {
      refreshTokenCiphertext: secret.ciphertext,
      refreshTokenIv: secret.iv,
      refreshTokenTag: secret.tag,
      refreshTokenEncryptedDek: secret.encryptedDek,
      refreshTokenEncryptedDekIv: secret.encryptedDekIv,
      refreshTokenEncryptedDekTag: secret.encryptedDekTag,
    };
  }

  decrypt(encrypted: EncryptedCalendarRefreshToken): string {
    return this.decryptSecret({
      ciphertext: encrypted.refreshTokenCiphertext,
      iv: encrypted.refreshTokenIv,
      tag: encrypted.refreshTokenTag,
      encryptedDek: encrypted.refreshTokenEncryptedDek,
      encryptedDekIv: encrypted.refreshTokenEncryptedDekIv,
      encryptedDekTag: encrypted.refreshTokenEncryptedDekTag,
    });
  }

  encryptSecret(value: string): EncryptedCalendarSecret {
    const dataEncryptionKey = crypto.randomBytes(32);

    const encryptedValue = encryptWithAesGcm(dataEncryptionKey, value);
    const encryptedDek = encryptWithAesGcm(this.keyEncryptionKey, dataEncryptionKey);

    return {
      ciphertext: encryptedValue.ciphertext.toString("base64"),
      iv: encryptedValue.iv.toString("base64"),
      tag: encryptedValue.authTag.toString("base64"),
      encryptedDek: encryptedDek.ciphertext.toString("base64"),
      encryptedDekIv: encryptedDek.iv.toString("base64"),
      encryptedDekTag: encryptedDek.authTag.toString("base64"),
    };
  }

  decryptSecret(secret: EncryptedCalendarSecret): string {
    const dataEncryptionKey = decryptWithAesGcm(this.keyEncryptionKey, {
      ciphertext: Buffer.from(secret.encryptedDek, "base64"),
      iv: Buffer.from(secret.encryptedDekIv, "base64"),
      authTag: Buffer.from(secret.encryptedDekTag, "base64"),
    });
    const value = decryptWithAesGcm(dataEncryptionKey, {
      ciphertext: Buffer.from(secret.ciphertext, "base64"),
      iv: Buffer.from(secret.iv, "base64"),
      authTag: Buffer.from(secret.tag, "base64"),
    });

    return value.toString("utf8");
  }
}
