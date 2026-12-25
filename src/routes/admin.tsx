import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Check, Heart, Loader2, LockKeyhole, LogOut, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAdminDashboard, lockAdmin, unlockAdmin } from "@/lib/admin.functions";
import { confirmationPercentage, safeAdminSearch } from "@/lib/admin";

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): { q?: string; status?: string; page?: number } => ({
    ...(typeof search["q"] === "string" ? { q: search["q"] } : {}),
    ...(typeof search["status"] === "string" ? { status: search["status"] } : {}),
    ...(Number.isFinite(Number(search["page"])) ? { page: Number(search["page"]) } : {}),
  }),
  loaderDeps: ({ search }) => safeAdminSearch(search),
  loader: ({ deps }) => getAdminDashboard({ data: deps }),
  staleTime: 0,
  gcTime: 0,
  pendingMs: 200,
  pendingComponent: () => <main className="grid min-h-screen place-content-center"><p role="status" className="flex items-center gap-3"><Loader2 className="animate-spin" /> Carregando painel…</p></main>,
  errorComponent: ({ error, reset }) => <AdminError reset={reset} details={errorDetails(error)} />,
  notFoundComponent: () => <p className="p-8">Painel não encontrado.</p>,
  head: () => ({ meta: [
    { title: "Painel privado | Aline e Alan" },
    { name: "description", content: "Acesso privado ao acompanhamento de presenças de Aline e Alan." },
    { name: "robots", content: "noindex, nofollow, noarchive" },
    { property: "og:title", content: "Painel privado | Aline e Alan" },
    { property: "og:description", content: "Área privada do casamento." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminPage,
});

function errorDetails(caught: unknown) {
  return caught instanceof Error ? `Tipo: ${caught.name}\nMensagem: ${caught.message}\nPilha:\n${caught.stack ?? "indisponível"}` : `Erro: ${String(caught)}`;
}

function AdminError({ reset, details }: { reset: () => void; details: string }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  return <main className="mx-auto grid min-h-screen w-full max-w-3xl content-center gap-5 p-6 text-center">
    <h1 className="text-3xl">Não foi possível abrir o painel</h1>
    <p>Tente novamente em instantes.</p>
    <section aria-label="Detalhes do erro" className="min-w-0 rounded-lg border border-gold/40 bg-paper p-5 text-left">
      <h2 className="mb-3 text-lg font-semibold">Detalhes do erro</h2>
      <pre role="alert" className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words font-mono text-sm select-text">{details}</pre>
      <Button variant="outline" className="mt-4" onClick={async () => { try { await navigator.clipboard.writeText(details); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copiado!" : "Copiar erro completo"}</Button>
      <p className="mt-3 text-sm text-muted-foreground">Copie e compartilhe estes detalhes para investigar. Senhas e cookies não são incluídos.</p>
    </section>
    <Button onClick={async () => { await router.invalidate(); reset(); }}>Tentar novamente</Button>
  </main>;
}

function AdminPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  if (!data.authenticated) return <AdminLogin configured={data.configured} />;
  if (data.dashboard) return <Dashboard dashboard={data.dashboard} />;
  return <AdminError details={data.loadError ?? "Etapa: abrir o painel\nO serviço não retornou convidados nem detalhes do erro."} reset={() => { void router.invalidate(); }} />;
}

function AdminLogin({ configured }: { configured: boolean }) {
  const router = useRouter();
  const unlock = useServerFn(unlockAdmin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return <main className="flex min-h-screen items-center justify-center px-5 py-12">
    <section className="w-full max-w-md rounded-xl border border-gold/40 bg-paper p-8 text-center shadow-xl sm:p-12">
      <p className="font-script text-5xl text-primary">Aline e Alan</p>
      <div className="mx-auto my-7 flex size-12 items-center justify-center rounded-full border border-gold/50"><LockKeyhole className="size-5" /></div>
      <h1 className="text-3xl font-semibold">Nosso painel</h1><p className="mt-3 text-lg text-muted-foreground">Um espaço só de vocês para acompanhar cada presença.</p>
      <form className="mt-8 space-y-4 text-left" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const password = String(new FormData(form).get("password") ?? "");
        setBusy(true); setError("");
        try {
          const result = await unlock({ data: { password } });
          form.reset();
          if (result.ok) {
            await router.invalidate({ sync: true });
            setError("Se o painel não abrir, permita cookies para este site ou abra o convite em uma nova aba.");
          } else setError(result.reason === "password" ? "Senha incorreta. Tente novamente." : result.reason === "origin" ? "Abra o painel diretamente neste site e tente novamente." : "O acesso está indisponível. Tente novamente em instantes.");
        } catch (caught) { setError(`Não foi possível entrar. Tente novamente.\n${errorDetails(caught)}`); }
        finally { setBusy(false); }
      }}>
        <label htmlFor="admin-password" className="block text-lg font-semibold">Senha de acesso</label>
        <Input id="admin-password" name="password" type="password" autoComplete="current-password" required maxLength={512} className="h-12 bg-background/30" disabled={busy || !configured} />
        {!configured && <p role="alert">A senha de acesso ainda não foi configurada.</p>}
        {error && <p role="alert" className="whitespace-pre-wrap break-words text-destructive select-text">{error}</p>}
        <Button className="h-12 w-full text-base" type="submit" disabled={busy || !configured || !ready}>{busy ? <><Loader2 className="animate-spin" /> Entrando…</> : "Entrar no painel"}</Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">Acesso privado · Somente consulta</p>
    </section>
  </main>;
}

function Dashboard({ dashboard }: { dashboard: import("zod").infer<typeof import("@/lib/admin").adminDashboardSchema> }) {
  const router = useRouter();
  const navigate = Route.useNavigate();
  const search = safeAdminSearch(Route.useSearch());
  const logout = useServerFn(lockAdmin);
  const [query, setQuery] = useState(search.q);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  useEffect(() => setQuery(search.q), [search.q]);
  const { stats, rows, matching } = dashboard;
  const percentage = confirmationPercentage(stats.confirmed, stats.total);
  const cards = [["Convidados principais", stats.primary_guests], ["Acompanhantes", stats.companions], ["Confirmados", stats.confirmed], ["Pendentes", stats.pending], ["Confirmação geral", `${percentage}%`]];
  return <main className="mx-auto min-h-screen max-w-7xl px-5 py-8 sm:px-10 sm:py-12">
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 border-b border-gold/40 pb-7">
      <div className="min-w-0"><p className="font-script text-4xl sm:text-5xl">Aline e Alan</p><h1 className="mt-4 text-2xl font-semibold sm:text-3xl">Presenças no nosso grande dia</h1><p className="mt-2 text-muted-foreground">Painel privado · Somente consulta</p></div>
      <Button variant="outline" disabled={leaving || !ready} onClick={async () => { setLeaving(true); setError(""); try { await logout(); await router.invalidate({ sync: true }); } catch (caught) { setError(`Não foi possível sair. Tente novamente.\n${errorDetails(caught)}`); setLeaving(false); } }}><LogOut /> {leaving ? "Saindo…" : "Sair"}</Button>
    </header>
    {error && <p role="alert" className="mt-4 whitespace-pre-wrap break-words text-destructive select-text">{error}</p>}
    <section aria-label="Resumo de presenças" className="my-8 grid grid-cols-2 gap-3 lg:grid-cols-5">
      {cards.map(([label, value]) => <article key={label} className="rounded-lg border border-gold/30 bg-paper p-5 shadow-sm"><p className="text-base text-muted-foreground">{label}</p><p className="mt-3 text-4xl font-semibold tabular-nums">{value}</p></article>)}
    </section>
    <section className="rounded-xl border border-gold/30 bg-paper p-5 shadow-sm sm:p-8">
      <div className="mb-6 flex items-center gap-3"><Users className="size-5 text-primary" /><h2 className="text-2xl font-semibold">Lista de convidados</h2></div>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void navigate({ search: { ...search, q: query.trim(), page: 1 } }); }}>
        <label className="sr-only" htmlFor="admin-search">Buscar convidado por nome</label>
        <Input id="admin-search" type="search" value={query} maxLength={100} placeholder="Buscar convidado por nome" onChange={(event) => setQuery(event.target.value)} className="h-11 bg-background/20" />
        <Button type="submit" className="h-11" disabled={!ready}><Search /><span className="hidden sm:inline">Buscar</span><span className="sr-only sm:hidden">Buscar</span></Button>
      </form>
      <nav aria-label="Filtrar por presença" className="my-5 flex flex-wrap gap-2">
        {([['all', 'Todos'], ['confirmed', 'Confirmados'], ['pending', 'Pendentes']] as const).map(([status, label]) => <Button key={status} aria-pressed={search.status === status} variant={search.status === status ? "default" : "outline"} disabled={!ready} onClick={() => void navigate({ search: { ...search, status, page: 1 } })}>{label}</Button>)}
      </nav>
      <p className="mb-4 text-sm text-muted-foreground" role="status">{matching} {matching === 1 ? "pessoa encontrada" : "pessoas encontradas"} · Confirmados e pendentes incluem acompanhantes.</p>
      {rows.length === 0 ? <div className="py-14 text-center"><Heart className="mx-auto mb-4 size-7 text-gold" /><p className="text-xl">Nenhum convidado encontrado</p><p className="mt-2 text-muted-foreground">{stats.total === 0 ? "Os convidados aparecerão aqui quando forem cadastrados." : "Tente outro nome ou filtro."}</p></div> : <div className="space-y-3">
        <div className="hidden grid-cols-[2fr_1.6fr_1fr_1fr] gap-4 border-b pb-3 text-sm text-muted-foreground md:grid"><span>Convidado / Tipo</span><span>Responsável pelo convite</span><span>Presença</span><span>Resposta enviada</span></div>
        {rows.map((guest) => <article key={guest.id} aria-label={guest.name} className="grid gap-4 rounded-lg border border-border/50 p-4 md:grid-cols-[2fr_1.6fr_1fr_1fr] md:items-center md:rounded-none md:border-0 md:border-b md:px-0">
          <div className="min-w-0"><h3 className="break-words text-xl font-semibold">{guest.name}</h3><p className="text-sm text-muted-foreground">{guest.is_companion ? "Acompanhante" : "Convidado principal"}</p></div>
          <div className="min-w-0"><span className="block text-sm text-muted-foreground md:hidden">Responsável pelo convite</span><p className="break-words">{guest.is_companion ? guest.host_name ?? "Não identificado" : "Convite próprio"}</p></div>
          <div><span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${guest.confirmed ? "bg-primary text-primary-foreground" : "border border-gold/60 bg-secondary/40 text-foreground"}`}>{guest.confirmed && <Check className="size-3" />}{guest.confirmed ? "Confirmado" : "Pendente"}</span></div>
          <p className="text-sm"><span className="md:hidden">Resposta enviada: </span>{guest.rsvp_completed ? "Sim" : "Não"}</p>
        </article>)}
      </div>}
      <div className="mt-6 flex items-center justify-between gap-2"><Button variant="outline" disabled={search.page <= 1 || !ready} onClick={() => void navigate({ search: { ...search, page: search.page - 1 } })}>Anterior</Button><p className="text-sm">Página {search.page} de {Math.max(1, Math.ceil(matching / 25))}</p><Button variant="outline" disabled={search.page * 25 >= matching || !ready} onClick={() => void navigate({ search: { ...search, page: search.page + 1 } })}>Próxima</Button></div>
      <p className="mt-7 border-t pt-4 text-sm text-muted-foreground">Pendente indica presença não confirmada, inclusive quem já respondeu que não comparecerá. “Resposta enviada” mostra se a confirmação foi concluída.</p>
    </section>
  </main>;
}