// Server-only: signed-cookie session helpers. Credentials and rep profiles come from the FastAPI backend.
import { getCookie } from "@tanstack/react-start/server";

export const SESSION_COOKIE = "vg_session";
// Idle cap on the cookie payload; the cookie itself is a browser-session cookie (no Max-Age).
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const SECRET = process.env.SESSION_SECRET ?? "vanguard-sales-hub-dev-secret-change-me";

/** A row of the workbook's sales_reps sheet, plus the login that maps to it. */
export interface SessionUser {
  id: string;
  userId: string;
  name: string;
  firstName: string;
  initials: string;
  title: string;
  region: string;
  segment: string;
  isManager: boolean;
  managerName: string | null;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromBase64Url = (value: string) => {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

const hmacKey = () =>
  crypto.subtle.importKey("raw", encoder.encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function createSessionToken(user: SessionUser): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ user, exp: Date.now() + SESSION_TTL_MS })));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(), encoder.encode(payload)));
  return `${payload}.${toBase64Url(signature)}`;
}

export async function readSessionUser(): Promise<SessionUser | null> {
  const token = getCookie(SESSION_COOKIE);
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", await hmacKey(), fromBase64Url(signature), encoder.encode(payload));
    if (!valid) return null;
    const { user, exp } = JSON.parse(decoder.decode(fromBase64Url(payload))) as { user?: SessionUser; exp?: number };
    return user && typeof exp === "number" && exp > Date.now() ? user : null;
  } catch {
    return null;
  }
}
