import { Link } from "@tanstack/react-router";
import { Heart, Loader2, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/gifts";
import { paymentStatusLabel } from "@/lib/payments";

export type PaymentView = {
  payment: {
    id: string;
    guestId: string;
    amountCents: number;
    status: string;
    updatedAt: string;
  };
  selections: Array<{
    selectionId: string;
    giftId: string;
    name: string;
    priceCents: number;
    quantity: number;
    paymentStatus: string;
  }>;
};

export function PaymentReturnShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="gift-page min-h-screen bg-paper text-foreground">
      <header className="mx-auto flex max-w-3xl items-center justify-between border-b border-primary/15 px-6 py-5">
        <p className="font-script text-3xl text-primary">Aline e Alan</p>
        <Button asChild variant="ghost" size="sm">
          <Link to="/">Início</Link>
        </Button>
      </header>
      <section className="mx-auto max-w-xl px-6 py-16 text-center">
        <Heart className="mx-auto h-10 w-10 text-gold" />
        <h1 className="mt-6 font-script text-5xl text-primary">{title}</h1>
        {children}
      </section>
    </main>
  );
}

export function PaymentReturnLoading() {
  return (
    <PaymentReturnShell title="Confirmando pagamento">
      <div className="mt-8 space-y-3">
        <Skeleton className="mx-auto h-5 w-2/3" />
        <Skeleton className="mx-auto h-5 w-1/2" />
        <Skeleton className="mx-auto h-24 w-full" />
      </div>
    </PaymentReturnShell>
  );
}

export function PaymentGiftList({ view }: { view: PaymentView }) {
  return (
    <div className="mt-8 border-y border-primary/20 py-6 text-left">
      <ul className="space-y-3">
        {view.selections.map((item) => (
          <li key={item.selectionId} className="flex items-start justify-between gap-4">
            <span className="flex flex-wrap items-center gap-2">
              {item.name}
              {item.quantity > 1 && (
                <span className="text-sm text-muted-foreground">× {item.quantity}</span>
              )}
              <Badge variant="outline">{paymentStatusLabel(item.paymentStatus)}</Badge>
            </span>
            <span className="shrink-0">{formatMoney(item.priceCents * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-5 flex justify-between text-xl font-semibold">
        <span>Total</span>
        <span>{formatMoney(view.payment.amountCents)}</span>
      </p>
    </div>
  );
}

export function PaymentAccessDenied() {
  return (
    <PaymentReturnShell title="Acesso indisponível">
      <p className="mt-6 text-xl">Não encontramos este pagamento neste navegador.</p>
      <Button asChild className="mt-8">
        <Link to="/">Voltar ao convite</Link>
      </Button>
    </PaymentReturnShell>
  );
}

export function PaymentErrorAlert({ message }: { message: string }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" className="mt-6 text-left">
      <AlertTitle>Algo deu errado</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function RefreshStatusButton({
  refreshing,
  onRefresh,
}: {
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <Button variant="outline" className="mt-6" disabled={refreshing} onClick={onRefresh}>
      {refreshing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
      {refreshing ? "Atualizando..." : "Atualizar status"}
    </Button>
  );
}
