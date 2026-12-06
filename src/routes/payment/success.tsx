import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PaymentGiftList, PaymentReturnShell } from "@/components/PaymentReturn";
import { getPaymentStatus } from "@/lib/payments.functions";
import { paymentReturnSearchSchema, paymentStatusLabel } from "@/lib/payments";

export const Route = createFileRoute("/payment/success")({
  validateSearch: (search) => paymentReturnSearchSchema.parse(search),
  loaderDeps: ({ search }) => ({ paymentId: search.external_reference }),
  loader: async ({ deps }) => {
    // Guests may come back from Mercado Pago in a different browser (no access cookie)
    // or without a payment reference. Never redirect away: the page falls back to a
    // generic confirmation that exposes no private data.
    if (!deps.paymentId) return { ok: false as const, reason: "not_found" as const };
    try {
      return await getPaymentStatus({ data: { paymentId: deps.paymentId } });
    } catch {
      return { ok: false as const, reason: "unavailable" as const };
    }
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
  if (!result.ok) {
    return (
      <PaymentReturnShell title="Pagamento confirmado!">
        <p className="mt-6 text-xl">
          Obrigado pelo carinho. Seus presentes foram confirmados com muito amor.
        </p>
        <p className="mt-8 font-script text-3xl text-primary">Com amor, Aline e Alan</p>
        <Button asChild variant="outline" className="mt-8">
          <Link to="/">Voltar ao convite</Link>
        </Button>
      </PaymentReturnShell>
    );
  }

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
