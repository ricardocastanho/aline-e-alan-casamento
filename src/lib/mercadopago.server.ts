import { createHmac, timingSafeEqual } from "node:crypto";
import { MercadoPagoConfig, Preference, Payment } from "mercadopago";
import { getAppUrl, getMercadoPagoAccessToken, getMercadoPagoWebhookSecret } from "@/lib/payments.env";

export type PreferenceItemInput = {
  id: string;
  title: string;
  priceCents: number;
  quantity: number;
};

function createClient() {
  return new MercadoPagoConfig({
    accessToken: getMercadoPagoAccessToken(),
    options: { timeout: 10000 },
  });
}

export async function createCheckoutPreference(input: {
  paymentId: string;
  guestId: string;
  items: PreferenceItemInput[];
  guestName?: string;
}) {
  const appUrl = getAppUrl();
  const preference = new Preference(createClient());
  const body: {
    items: Array<{
      id: string;
      title: string;
      quantity: number;
      unit_price: number;
      currency_id: string;
    }>;
    external_reference: string;
    back_urls: { success: string; failure: string; pending: string };
    auto_return: "approved";
    notification_url: string;
    statement_descriptor: string;
    payer?: { name: string };
  } = {
    items: input.items.map((item) => ({
      id: item.id,
      title: item.title,
      quantity: item.quantity,
      unit_price: Number((item.priceCents / 100).toFixed(2)),
      currency_id: "BRL",
    })),
    external_reference: input.paymentId,
    back_urls: {
      success: `${appUrl}/success?guestId=${encodeURIComponent(input.guestId)}`,
      failure: `${appUrl}/payment/failure?external_reference=${input.paymentId}`,
      pending: `${appUrl}/payment/pending?external_reference=${input.paymentId}`,
    },
    auto_return: "approved",
    notification_url: `${appUrl}/api/webhooks/mercadopago`,
    statement_descriptor: "ALINE E ALAN",
  };
  if (input.guestName) {
    body.payer = { name: input.guestName };
  }
  const created = await preference.create({
    body,
    requestOptions: { idempotencyKey: input.paymentId },
  });
  // Production credentials expose init_point; test credentials expose sandbox_init_point.
  // Prefer the live URL when present so prod never redirects into sandbox.
  const accessToken = getMercadoPagoAccessToken();
  const useSandbox = accessToken.startsWith("TEST-");
  const checkoutUrl = useSandbox
    ? (created.sandbox_init_point ?? created.init_point)
    : (created.init_point ?? created.sandbox_init_point);
  if (!created.id || !checkoutUrl) {
    return { ok: false as const, reason: "preference" as const };
  }
  return {
    ok: true as const,
    preferenceId: String(created.id),
    checkoutUrl,
  };
}

export async function fetchMercadoPagoPayment(paymentId: string) {
  const payment = new Payment(createClient());
  const result = await payment.get({ id: paymentId });
  if (!result || result.status == null) {
    return null;
  }
  return {
    id: result.id != null ? String(result.id) : paymentId,
    status: String(result.status),
    externalReference: result.external_reference ? String(result.external_reference) : null,
  };
}

export function validateMercadoPagoWebhookSignature(input: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
}) {
  if (!input.xSignature) return false;
  let secret: string;
  try {
    secret = getMercadoPagoWebhookSecret();
  } catch {
    return false;
  }
  let ts: string | undefined;
  let hash: string | undefined;
  for (const part of input.xSignature.split(",")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === "ts") ts = val;
    if (key === "v1") hash = val;
  }
  if (!ts || !hash) return false;
  const dataId = input.dataId ? input.dataId.toLowerCase() : "";
  const parts: string[] = [];
  if (dataId) parts.push(`id:${dataId}`);
  if (input.xRequestId) parts.push(`request-id:${input.xRequestId}`);
  parts.push(`ts:${ts}`);
  const manifest = `${parts.join(";")};`;
  const computed = createHmac("sha256", secret).update(manifest).digest("hex");
  try {
    const left = Buffer.from(computed, "utf8");
    const right = Buffer.from(hash, "utf8");
    if (left.length !== right.length) return false;
    return timingSafeEqual(left, right);
  } catch {
    return false;
  }
}
