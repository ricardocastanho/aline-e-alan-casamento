import { z } from "zod";
import { formatMoney } from "@/lib/gifts";

export const paymentReturnSearchSchema = z.object({
  external_reference: z.string().uuid().optional().catch(undefined),
  payment_id: z.string().optional().catch(undefined),
  status: z.string().optional().catch(undefined),
});

export function paymentStatusLabel(status: string) {
  if (status === "approved" || status === "paid") return "Pago";
  if (status === "pending") return "Pendente";
  if (status === "rejected") return "Recusado";
  if (status === "cancelled") return "Cancelado";
  if (status === "refunded") return "Reembolsado";
  if (status === "charged_back") return "Estornado";
  return status;
}

export function formatPaymentTotal(amountCents: number) {
  return formatMoney(amountCents);
}
