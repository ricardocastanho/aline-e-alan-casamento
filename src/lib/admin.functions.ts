import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { adminDashboardSchema, adminQuerySchema } from "./admin";

export const getAdminDashboard = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => adminQuerySchema.parse(input))
  .handler(async ({ data }) => {
    const { hasAdminSession, isConfigured } = await import("./admin.server");
    if (!(await hasAdminSession())) return { authenticated: false as const, configured: isConfigured() };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const params = { _search: data.q, _status: data.status, _offset: (data.page - 1) * 25 };
      // Full diagnostics are returned only after the admin session check above; never add credentials or cookies.
      const { data: dashboard, error, status, statusText } = await supabaseAdmin.rpc("wedding_admin_dashboard", params);
      if (error) return { authenticated: true as const, loadError: [
        "Etapa: carregar convidados",
        "Operação: wedding_admin_dashboard",
        `Parâmetros: ${JSON.stringify(params)}`,
        `Horário (UTC): ${new Date().toISOString()}`,
        `Status HTTP: ${status} ${statusText ?? ""}`.trim(),
        `Código: ${error.code ?? "indisponível"}`,
        `Mensagem: ${error.message ?? "indisponível"}`,
        `Detalhes: ${error.details ?? "nenhum"}`,
        `Dica: ${error.hint ?? "nenhuma"}`,
        `Erro completo: ${JSON.stringify(error, null, 2)}`,
      ].join("\n") };
      const parsed = adminDashboardSchema.safeParse(dashboard);
      if (!parsed.success) return { authenticated: true as const, loadError: `Etapa: validar resposta do painel\n${parsed.error.issues.map((issue) => `${issue.path.join(".") || "resposta"}: ${issue.code} — ${issue.message}`).join("\n")}` };
      return { authenticated: true as const, dashboard: parsed.data };
    } catch (caught) {
      const detail = caught instanceof Error ? `Tipo: ${caught.name}\nMensagem: ${caught.message}\nPilha:\n${caught.stack ?? "indisponível"}` : `Valor: ${String(caught)}`;
      return { authenticated: true as const, loadError: `Etapa: conectar ao serviço de convidados\nHorário (UTC): ${new Date().toISOString()}\n${detail}` };
    }
  });

export const unlockAdmin = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ password: z.string().min(1).max(512) }).parse(input))
  .handler(async ({ data }) => {
    const { loginAdmin } = await import("./admin.server");
    return loginAdmin(data.password);
  });

export const lockAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const { logoutAdmin } = await import("./admin.server");
  return logoutAdmin();
});