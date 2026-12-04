import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  PaymentAccessDenied,
  PaymentErrorAlert,
  PaymentGiftList,
  PaymentReturnShell,
} from "@/components/PaymentReturn";
import { createGiftCheckout, getPaymentStatus } from "@/lib/payments.functions";
import { paymentReturnSearchSchema, paymentStatusLabel } from "@/lib/payments";

export const Route = createFileRoute("/payment/failure")({
  validateSearch: (search) => paymentReturnSearchSchema.parse(search),
  loaderDeps: ({ search }) => ({ paymentId: search.external_reference }),
  loader: async ({ deps }) => {
    if (!deps.paymentId) throw redirect({ to: "/" });
    return getPaymentStatus({ data: { paymentId: deps.paymentId } });
  },
  head: () => ({
    meta: [
      { title: "Aline & Alan — Pagamento não concluído" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PaymentFailurePage,
});

function PaymentFailurePage() {
  const result = Route.useLoaderData();
  const checkout = useServerFn(createGiftCheckout);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  if (!result.ok) return <PaymentAccessDenied />;

  const retry = async () => {
    setPaying(true);
    setError("");
    try {
      const response = await checkout({ data: { guestId: result.payment.guestId } });
      if (!response.ok || !("checkoutUrl" in response)) {
        setError("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
        return;
      }
      window.location.assign(response.checkoutUrl);
    } catch {
      setError("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <PaymentReturnShell title="Pagamento não concluído">
      <p className="mt-6 text-xl">
        O pagamento não foi finalizado. Você pode tentar novamente quando quiser — seus presentes
        continuam guardados.
      </p>
      <div className="mt-4 flex justify-center">
        <Badge variant="outline">{paymentStatusLabel(result.payment.status)}</Badge>
      </div>
      {result.selections.length > 0 && <PaymentGiftList view={result} />}
      <Button className="mt-8" disabled={paying} onClick={retry}>
        {paying ? <Loader2 className="animate-spin" /> : null}
        {paying ? "Abrindo checkout..." : "Tentar novamente"}
      </Button>
      <PaymentErrorAlert message={error} />
      <Button asChild variant="outline" className="mt-4">
        <Link to="/success" search={{ guestId: result.payment.guestId, edit: true }}>
          Voltar aos presentes
        </Link>
      </Button>
    </PaymentReturnShell>
  );
}
