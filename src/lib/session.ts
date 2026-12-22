import crypto from "crypto";
import { cookies } from "next/headers";

export interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expiry_date?: number;
  scope?: string;
}

const COOKIE_NAME = "ultron_google_session";

function getEncryptionKey(): Buffer {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    "ultron-dev-ephemeral-secret-change-in-production";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptPayload(data: object): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const json = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptPayload<T>(token: string): T | null {
  try {
    const key = getEncryptionKey();
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8")) as T;
  } catch {
    return null;
  }
}

export async function getGoogleTokens(): Promise<GoogleTokens | null> {
  const store = await cookies();
  const value = store.get(COOKIE_NAME)?.value;
  if (!value) return null;
  return decryptPayload<GoogleTokens>(value);
}

export async function setGoogleTokens(tokens: GoogleTokens): Promise<void> {
  const store = await cookies();
  const encrypted = encryptPayload(tokens);
  store.set(COOKIE_NAME, encrypted, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearGoogleTokens(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export function getOAuthStateCookieName(): string {
  return "ultron_oauth_state";
}
