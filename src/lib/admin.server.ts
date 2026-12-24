import { createHash, timingSafeEqual } from "node:crypto";
import { getRequestHeader, getRequestUrl, setResponseHeader, useSession } from "@tanstack/react-start/server";
import { adminSessionMatches, isAdminMutationOrigin } from "./admin-session.server";

export function passwordMatches(input: string, expected: string) {
  return timingSafeEqual(createHash("sha256").update(input).digest(), createHash("sha256").update(expected).digest());
}

export function privateResponse() {
  setResponseHeader("Cache-Control", "no-store, private");
  setResponseHeader("Vary", "Cookie");
}

export function isConfigured() {
  return Boolean(process.env["ADMIN_PASSWORD"] && (process.env["ADMIN_SESSION_SECRET"]?.length ?? 0) >= 32);
}

async function session() {
  const secret = process.env["ADMIN_SESSION_SECRET"];
  if (!secret || secret.length < 32) throw new Error("Admin access is not configured");
  const secure = getRequestUrl().protocol === "https:" || process.env["NODE_ENV"] === "production";
  return useSession<{ authenticated?: boolean; passwordVersion?: string }>({
    name: "wedding-admin",
    password: secret,
    maxAge: 8 * 60 * 60,
    // HTTPS previews run inside a cross-site iframe; Origin checks protect mutations.
    cookie: { httpOnly: true, secure, sameSite: secure ? "none" : "lax", path: "/" },
  });
}

function passwordVersion() {
  // Rotating either secret invalidates old sessions without exposing the shared password.
  return createHash("sha256").update(process.env["ADMIN_SESSION_SECRET"] ?? "").update(process.env["ADMIN_PASSWORD"] ?? "").digest("hex");
}

export async function hasAdminSession() {
  privateResponse();
  if (!isConfigured()) return false;
  const current = await session();
  return adminSessionMatches(current.data, passwordVersion());
}

function validMutationOrigin() {
  return isAdminMutationOrigin(getRequestHeader("origin"), getRequestUrl().origin, getRequestHeader("sec-fetch-site"));
}

export async function loginAdmin(password: string) {
  privateResponse();
  if (!isConfigured()) return { ok: false as const, reason: "configuration" as const };
  if (!validMutationOrigin()) return { ok: false as const, reason: "origin" as const };
  if (!passwordMatches(password, process.env["ADMIN_PASSWORD"]!)) return { ok: false as const, reason: "password" as const };
  const current = await session();
  await current.clear();
  await current.update({ authenticated: true, passwordVersion: passwordVersion() });
  return { ok: true as const };
}

export async function logoutAdmin() {
  privateResponse();
  if (!validMutationOrigin()) throw new Error("Acesso inválido.");
  const current = await session();
  await current.clear();
  return { ok: true as const };
}