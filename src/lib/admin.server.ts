import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { getRequestHeader, setResponseHeader, useSession } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export function passwordMatches(input: string, expected: string) {
  return timingSafeEqual(createHash("sha256").update(input).digest(), createHash("sha256").update(expected).digest());
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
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
  return useSession<{ token?: string; passwordVersion?: string }>({
    name: "wedding-admin",
    password: secret,
    maxAge: 8 * 60 * 60,
    cookie: { httpOnly: true, secure: process.env["NODE_ENV"] === "production", sameSite: "strict", path: "/" },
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
  if (!current.data.token || current.data.passwordVersion !== passwordVersion()) return false;
  const { data, error } = await supabaseAdmin.from("wedding_admin_sessions").select("expires_at")
    .eq("token_hash", hash(current.data.token)).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw new Error("Não foi possível verificar o acesso. Tente novamente.");
  return Boolean(data);
}

export async function loginAdmin(password: string) {
  privateResponse();
  if (!isConfigured()) return { ok: false as const, reason: "configuration" as const };
  if (getRequestHeader("sec-fetch-site") === "cross-site") return { ok: false as const, reason: "password" as const };
  // Only the platform's trusted connecting-IP header is used, never caller-supplied forwarding lists.
  // Hosts without that header share a conservative bucket rather than permitting bypass.
  const ip = getRequestHeader("cf-connecting-ip") ?? "shared-no-trusted-ip";
  const key = hash(`${process.env["ADMIN_SESSION_SECRET"]}:${ip}`);
  const { data: allowed, error } = await supabaseAdmin.rpc("wedding_admin_take_attempt", { _key: key });
  if (error) return { ok: false as const, reason: "unavailable" as const };
  if (!allowed) return { ok: false as const, reason: "limited" as const };
  if (!passwordMatches(password, process.env["ADMIN_PASSWORD"]!)) return { ok: false as const, reason: "password" as const };
  const current = await session();
  if (current.data.token) {
    const { error: revokeError } = await supabaseAdmin.from("wedding_admin_sessions").delete().eq("token_hash", hash(current.data.token));
    if (revokeError) return { ok: false as const, reason: "unavailable" as const };
  }
  const token = randomBytes(32).toString("hex");
  const { error: cleanupError } = await supabaseAdmin.from("wedding_admin_sessions").delete().lt("expires_at", new Date().toISOString());
  if (cleanupError) return { ok: false as const, reason: "unavailable" as const };
  const { error: saveError } = await supabaseAdmin.from("wedding_admin_sessions").insert({ token_hash: hash(token), expires_at: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString() });
  if (saveError) return { ok: false as const, reason: "unavailable" as const };
  await current.update({ token, passwordVersion: passwordVersion() });
  return { ok: true as const };
}

export async function logoutAdmin() {
  privateResponse();
  if (getRequestHeader("sec-fetch-site") === "cross-site") throw new Error("Acesso inválido.");
  const current = await session();
  if (current.data.token) {
    const { error } = await supabaseAdmin.from("wedding_admin_sessions").delete().eq("token_hash", hash(current.data.token));
    if (error) throw new Error("Não foi possível sair. Tente novamente.");
  }
  await current.clear();
  return { ok: true as const };
}