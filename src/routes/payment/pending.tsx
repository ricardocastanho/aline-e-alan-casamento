import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  PaymentAccessDenied,
  PaymentErrorAlert,
  PaymentGiftList,
  PaymentReturnShell,
  RefreshStatusButton,
} from "@/components/PaymentReturn";
import { getPaymentStatus } from "@/lib/payments.functions";
import { paymentReturnSearchSchema, paymentStatusLabel } from "@/lib/payments";

export const Route = createFileRoute("/payment/pending")({
  validateSearch: (search) => paymentReturnSearchSchema.parse(search),
  loaderDeps: ({ search }) => ({ paymentId: search.external_reference }),
  loader: async ({ deps }) => {
    if (!deps.paymentId) throw redirect({ to: "/" });
    return getPaymentStatus({ data: { paymentId: deps.paymentId } });
  },
  head: () => ({
    meta: [
      { title: "Aline & Alan — Pagamento pendente" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PaymentPendingPage,
});

function PaymentPendingPage() {
  const result = Route.useLoaderData();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  if (!result.ok) return <PaymentAccessDenied />;

  const refresh = async () => {
    setRefreshing(true);
    setError("");
    try {
      await router.invalidate();
    } catch {
      setError("Não foi possível atualizar o status agora. Tente novamente em instantes.");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <PaymentReturnShell title="Pagamento pendente">
      <p className="mt-6 text-xl">
        Se você pagou com Pix ou outro meio que precisa de confirmação, a atualização acontece
        automaticamente assim que o Mercado Pago avisar.
      </p>
      <div className="mt-4 flex justify-center">
        <Badge variant="outline">{paymentStatusLabel(result.payment.status)}</Badge>
      </div>
      {result.selections.length > 0 && <PaymentGiftList view={result} />}
      <RefreshStatusButton refreshing={refreshing} onRefresh={refresh} />
      <PaymentErrorAlert message={error} />
      {result.payment.status === "approved" && (
        <Button asChild className="mt-6">
          <Link to="/payment/success" search={{ external_reference: result.payment.id }}>
            Ver confirmação
          </Link>
        </Button>
      )}
      <Button asChild variant="outline" className="mt-4">
        <Link to="/success" search={{ guestId: result.payment.guestId, edit: true }}>
          Voltar aos presentes
        </Link>
      </Button>
    </PaymentReturnShell>
  );
}
