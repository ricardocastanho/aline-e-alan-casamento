import { createFileRoute } from "@tanstack/react-router";

function readHeader(request: Request, name: string) {
  return request.headers.get(name);
}

function readDataId(url: URL, body: { data?: { id?: string | number } } | null) {
  const fromQuery = url.searchParams.get("data.id");
  if (fromQuery) return fromQuery;
  if (body?.data?.id != null) return String(body.data.id);
  return null;
}

function readType(url: URL, body: { type?: string; topic?: string; action?: string } | null) {
  return url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body?.type ?? body?.topic ?? null;
}

export const Route = createFileRoute("/api/webhooks/mercadopago")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const xSignature = readHeader(request, "x-signature");
          const xRequestId = readHeader(request, "x-request-id");
          let body: {
            type?: string;
            topic?: string;
            action?: string;
            data?: { id?: string | number };
          } | null = null;
          try {
            body = await request.json();
          } catch {
            body = null;
          }

          const dataId = readDataId(url, body);
          const { validateMercadoPagoWebhookSignature, fetchMercadoPagoPayment } = await import(
            "@/lib/mercadopago.server"
          );
          const valid = validateMercadoPagoWebhookSignature({
            xSignature,
            xRequestId,
            dataId,
          });
          if (!valid) {
            return new Response(null, { status: 401 });
          }

          const type = readType(url, body);
          const action = body?.action ?? "";
          const isPayment =
            type === "payment" ||
            action.startsWith("payment.") ||
            (type == null && dataId != null);
          if (!isPayment) {
            return new Response(null, { status: 200 });
          }
          if (!dataId) {
            return new Response(null, { status: 200 });
          }

          const mpPayment = await fetchMercadoPagoPayment(dataId);
          if (!mpPayment?.externalReference) {
            console.error("[payments] webhook payment lookup failed", { dataId });
            return new Response(null, { status: 200 });
          }

          const paymentId = mpPayment.externalReference;
          const uuidCheck =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          if (!uuidCheck.test(paymentId)) {
            console.error("[payments] webhook invalid external_reference");
            return new Response(null, { status: 200 });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.rpc("apply_mercado_pago_payment", {
            _payment_id: paymentId,
            _mp_payment_id: mpPayment.id,
            _status: mpPayment.status,
          });
          if (error) {
            console.error("[payments] apply_mercado_pago_payment failed", { paymentId });
          }
          return new Response(null, { status: 200 });
        } catch (error) {
          console.error("[payments] webhook handler failed", {
            message: error instanceof Error ? error.message : "unknown",
          });
          return new Response(null, { status: 200 });
        }
      },
    },
  },
});
