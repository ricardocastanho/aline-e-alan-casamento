export function getMercadoPagoAccessToken() {
  const value = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!value) {
    throw new Error("Missing environment variable: MERCADO_PAGO_ACCESS_TOKEN");
  }
  return value;
}

export function getMercadoPagoWebhookSecret() {
  const value = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  if (!value) {
    throw new Error("Missing environment variable: MERCADO_PAGO_WEBHOOK_SECRET");
  }
  return value;
}

export function getAppUrl() {
  const value = process.env.APP_URL;
  if (!value) {
    throw new Error("Missing environment variable: APP_URL");
  }
  return value.replace(/\/$/, "");
}
