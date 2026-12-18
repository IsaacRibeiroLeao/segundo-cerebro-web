import { timingSafeEqual, createHmac } from "node:crypto";

// Public HMAC verification key published by AbacatePay (not an API key).
export const ABACATE_PUBLIC_KEY = "t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9";
export function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function verifyWebhook(raw: Uint8Array, received: string, signature: string, secret: string): boolean {
  return secret.length >= 32 && safeEqual(received, secret) &&
    safeEqual(signature, createHmac("sha256", ABACATE_PUBLIC_KEY).update(raw).digest("base64"));
}
export function hasAccess(row: {status: string; access_until: string | null}, now = Date.now()): boolean {
  return (row.status === "ACTIVE" || row.status === "CANCELLED") &&
    row.access_until !== null && Date.parse(row.access_until) > now;
}
export function checkoutExternalId(id: string): string { return "sc:" + id; }
export function parseExternalId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^sc:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(value);
  return match?.[1] ?? null;
}
export function validProviderUrl(value: unknown): string {
  if (typeof value !== "string") throw new Error("Missing provider URL");
  const url = new URL(value);
  if (url.protocol !== "https:" || !["app.abacatepay.com", "portal.abacatepay.com"].includes(url.hostname) ||
      url.username || url.password || url.port) throw new Error("Untrusted provider URL");
  return url.href;
}
export function validDate(value: unknown): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error("Missing provider date");
  return new Date(value).toISOString();
}
export function paidStatus(value: unknown): boolean {
  return value === "APPROVED" || value === "PAID";
}
