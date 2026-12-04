import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rsvpSchema, sanitizeName, maxNameLength } from "@/lib/rsvp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const invitationCheckSchema = z.object({
  guestName: z.string().transform(sanitizeName).pipe(z.string().min(1).max(maxNameLength)),
  companions: z.array(z.string().transform(sanitizeName).pipe(z.string().min(1).max(maxNameLength))).default([]),
});

function isNotInvitedError(message: string | undefined) {
  return Boolean(message?.includes("not_invited"));
}

type AdminClient = SupabaseClient<Database>;

async function matchesExactInvite(
  supabase: AdminClient,
  guestName: string,
  companionNames: string[],
): Promise<{ ok: true } | { ok: false; reason: "not_invited" | "unavailable" }> {
  const { data: hostNormalized, error: hostNormError } = await supabase.rpc("normalize_guest_name", {
    _name: guestName,
  });
  if (hostNormError) {
    console.error("normalize_guest_name failed", hostNormError.message);
    return { ok: false, reason: "unavailable" };
  }
  if (!hostNormalized) return { ok: false, reason: "not_invited" };

  const { data: host, error: hostError } = await supabase
    .from("guests")
    .select("id")
    .eq("normalized_name", hostNormalized)
    .eq("is_companion", false)
    .maybeSingle();
  if (hostError) {
    console.error("guest lookup failed", hostError.message);
    return { ok: false, reason: "unavailable" };
  }
  if (!host) return { ok: false, reason: "not_invited" };

  const { data: dbCompanions, error: companionsError } = await supabase
    .from("guests")
    .select("normalized_name")
    .eq("host_guest_id", host.id);
  if (companionsError) {
    console.error("companion lookup failed", companionsError.message);
    return { ok: false, reason: "unavailable" };
  }

  const dbNames = new Set((dbCompanions ?? []).map((row) => row.normalized_name));
  const requestedNames = new Set<string>();

  const normalizedCompanions = await Promise.all(
    companionNames.map((name) => supabase.rpc("normalize_guest_name", { _name: name })),
  );
  for (const result of normalizedCompanions) {
    if (result.error) {
      console.error("normalize_guest_name failed", result.error.message);
      return { ok: false, reason: "unavailable" };
    }
    if (result.data) requestedNames.add(result.data);
  }

  if (dbNames.size !== requestedNames.size) return { ok: false, reason: "not_invited" };
  for (const name of requestedNames) {
    if (!dbNames.has(name)) return { ok: false, reason: "not_invited" };
  }

  return { ok: true };
}

export const verifyInvitation = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => invitationCheckSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return matchesExactInvite(supabaseAdmin, data.guestName, data.companions);
  });

export const saveRsvp = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => rsvpSchema.parse(input))
  .handler(async ({ data }) => {
    const { getGiftTokenHash } = await import("@/lib/gifts.server");
    const tokenHash = await getGiftTokenHash(true);
    if (!tokenHash) return { ok: false as const, reason: "unavailable" as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const invite = await matchesExactInvite(
      supabaseAdmin,
      data.guestName,
      data.companions.map((companion) => companion.name),
    );
    if (!invite.ok) return { ok: false as const, reason: invite.reason };

    const { data: guestId, error } = await supabaseAdmin.rpc("save_rsvp_with_gift_access", {
      _guest_name: data.guestName,
      _guest_confirmed: data.guestConfirmed,
      _companions: data.companions,
      _token_hash: tokenHash,
    });
    if (error) {
      if (isNotInvitedError(error.message)) return { ok: false as const, reason: "not_invited" as const };
      console.error("save_rsvp failed", error.message);
      return { ok: false as const, reason: "unavailable" as const };
    }
    if (!guestId) return { ok: false as const, reason: "access" as const };
    return { ok: true as const, guestId };
  });

export const getRsvp = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => invitationCheckSchema.parse(input))
  .handler(async ({ data }) => {
    const { getGiftTokenHash } = await import("@/lib/gifts.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Exact personal invite is the reclaim capability (name alone is never enough).
    const invite = await matchesExactInvite(supabaseAdmin, data.guestName, data.companions);
    if (!invite.ok) return { ok: false as const, rows: [], guestId: null };

    const { data: normalizedName } = await supabaseAdmin.rpc("normalize_guest_name", { _name: data.guestName });
    if (!normalizedName) return { ok: false as const, rows: [], guestId: null };
    const { data: host } = await supabaseAdmin
      .from("guests")
      .select("id")
      .eq("normalized_name", normalizedName)
      .eq("is_companion", false)
      .maybeSingle();
    if (!host) return { ok: false as const, rows: [], guestId: null };

    const { data: access } = await supabaseAdmin
      .from("guest_gift_access")
      .select("token_hash")
      .eq("guest_id", host.id)
      .maybeSingle();
    if (!access) return { ok: false as const, rows: [], guestId: null };

    let tokenHash = await getGiftTokenHash();
    if (!tokenHash || tokenHash !== access.token_hash) {
      tokenHash = await getGiftTokenHash(true);
      if (!tokenHash) return { ok: false as const, rows: [], guestId: null };
      const { error: reclaimError } = await supabaseAdmin
        .from("guest_gift_access")
        .update({ token_hash: tokenHash })
        .eq("guest_id", host.id);
      if (reclaimError) {
        console.error("gift access reclaim failed", reclaimError.message);
        return { ok: false as const, rows: [], guestId: null };
      }
    }

    const { data: rows, error } = await supabaseAdmin.rpc("get_rsvp", { _guest_name: data.guestName });
    if (error) return { ok: false as const, rows: [], guestId: null };
    return { ok: true as const, rows: rows ?? [], guestId: host.id };
  });
