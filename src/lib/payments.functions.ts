import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const guestIdSchema = z.object({ guestId: z.string().uuid() });
const paymentIdSchema = z.object({ paymentId: z.string().uuid() });

type PrepareResult =
  | {
      ok: true;
      reuse: boolean;
      payment_id: string;
      checkout_url?: string;
      amount_cents: number;
      items: Array<{ gift_id: string; name: string; price_cents: number; quantity: number }>;
    }
  | { ok: false; reason: string };

export const createGiftCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => guestIdSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { authorizeGiftGuest } = await import("@/lib/gifts.server");
      const access = await authorizeGiftGuest(data.guestId);
      if (!access) return { ok: false as const, reason: "access" as const };

      const { data: prepared, error } = await access.supabaseAdmin.rpc("prepare_gift_payment", {
        _guest_id: data.guestId,
        _token_hash: access.tokenHash,
      });
      if (error || !prepared) {
        console.error("[payments] prepare_gift_payment failed", { guestId: data.guestId });
        return { ok: false as const, reason: "unavailable" as const };
      }

      const result = prepared as PrepareResult;
      if (!result.ok) {
        return { ok: false as const, reason: result.reason as "access" | "empty" | "rate_limited" | "unavailable" };
      }

      if (result.reuse && result.checkout_url) {
        return { ok: true as const, checkoutUrl: result.checkout_url, paymentId: result.payment_id };
      }

      const guest = await access.supabaseAdmin.from("guests").select("name").eq("id", data.guestId).maybeSingle();
      const { createCheckoutPreference } = await import("@/lib/mercadopago.server");
      const preference = await createCheckoutPreference({
        paymentId: result.payment_id,
        guestId: data.guestId,
        items: result.items.map((item) => ({
          id: item.gift_id,
          title: item.name,
          priceCents: item.price_cents,
          quantity: item.quantity,
        })),
        guestName: guest.data?.name,
      });
      if (!preference.ok) {
        console.error("[payments] preference create failed", { paymentId: result.payment_id });
        return { ok: false as const, reason: "unavailable" as const };
      }

      const { data: finalized, error: finalizeError } = await access.supabaseAdmin.rpc("finalize_gift_payment_checkout", {
        _payment_id: result.payment_id,
        _preference_id: preference.preferenceId,
        _checkout_url: preference.checkoutUrl,
      });
      if (finalizeError || finalized !== true) {
        console.error("[payments] finalize checkout failed", { paymentId: result.payment_id });
        return { ok: false as const, reason: "unavailable" as const };
      }

      return { ok: true as const, checkoutUrl: preference.checkoutUrl, paymentId: result.payment_id };
    } catch (error) {
      console.error("[payments] createGiftCheckout failed", {
        guestId: data.guestId,
        message: error instanceof Error ? error.message : "unknown",
      });
      return { ok: false as const, reason: "unavailable" as const };
    }
  });

export const getPaymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => paymentIdSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { authorizeGiftGuest } = await import("@/lib/gifts.server");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const payment = await supabaseAdmin
        .from("payments")
        .select("id, guest_id, amount_cents, status, created_at, updated_at")
        .eq("id", data.paymentId)
        .maybeSingle();
      if (payment.error || !payment.data) return { ok: false as const, reason: "not_found" as const };

      const access = await authorizeGiftGuest(payment.data.guest_id);
      if (!access) return { ok: false as const, reason: "access" as const };

      const selections = await access.supabaseAdmin
        .from("gift_selections")
        .select("id, gift_id, quantity, price_cents_at_selection, payment_status, gifts(name)")
        .eq("payment_id", data.paymentId);

      if (selections.error) return { ok: false as const, reason: "unavailable" as const };

      return {
        ok: true as const,
        payment: {
          id: payment.data.id,
          guestId: payment.data.guest_id,
          amountCents: payment.data.amount_cents,
          status: payment.data.status,
          updatedAt: payment.data.updated_at,
        },
        selections: (selections.data ?? []).map((item) => {
          const gift = item.gifts as { name?: string } | null;
          return {
            selectionId: item.id,
            giftId: item.gift_id,
            name: gift?.name ?? "Presente",
            priceCents: item.price_cents_at_selection,
            quantity: item.quantity,
            paymentStatus: item.payment_status,
          };
        }),
      };
    } catch {
      return { ok: false as const, reason: "unavailable" as const };
    }
  });
