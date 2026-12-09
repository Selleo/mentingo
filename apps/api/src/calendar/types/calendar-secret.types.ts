export type EncryptedCalendarSecret = {
  ciphertext: string;
  iv: string;
  tag: string;
  encryptedDek: string;
  encryptedDekIv: string;
  encryptedDekTag: string;
};
