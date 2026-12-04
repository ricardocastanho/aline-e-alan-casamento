import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  PaymentAccessDenied,
  PaymentGiftList,
  PaymentReturnShell,
} from "@/components/PaymentReturn";
import { getPaymentStatus } from "@/lib/payments.functions";
import { paymentReturnSearchSchema, paymentStatusLabel } from "@/lib/payments";

export const Route = createFileRoute("/payment/success")({
  validateSearch: (search) => paymentReturnSearchSchema.parse(search),
  loaderDeps: ({ search }) => ({ paymentId: search.external_reference }),
  loader: async ({ deps }) => {
    if (!deps.paymentId) throw redirect({ to: "/" });
    return getPaymentStatus({ data: { paymentId: deps.paymentId } });
  },
  head: () => ({
    meta: [
      { title: "Aline & Alan — Pagamento confirmado" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PaymentSuccessPage,
});

function PaymentSuccessPage() {
  const result = Route.useLoaderData();
  if (!result.ok) return <PaymentAccessDenied />;

  const approved = result.payment.status === "approved";
  const pending = result.payment.status === "pending";

  return (
    <PaymentReturnShell title={approved ? "Pagamento confirmado!" : "Recebemos seu retorno"}>
      <p className="mt-6 text-xl">
        {approved
          ? "Obrigado pelo carinho. Seus presentes foram confirmados com muito amor."
          : pending
            ? "Seu pagamento ainda está em processamento. A confirmação acontece automaticamente."
            : "Estamos conferindo o status do seu pagamento."}
      </p>
      <div className="mt-4 flex justify-center">
        <Badge variant="outline">{paymentStatusLabel(result.payment.status)}</Badge>
      </div>
      {result.selections.length > 0 && <PaymentGiftList view={result} />}
      <p className="mt-8 font-script text-3xl text-primary">Com amor, Aline e Alan</p>
      <Button asChild variant="outline" className="mt-8">
        <Link to="/success" search={{ guestId: result.payment.guestId, edit: true }}>
          Voltar aos presentes
        </Link>
      </Button>
    </PaymentReturnShell>
  );
}
