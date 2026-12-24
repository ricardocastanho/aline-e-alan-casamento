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
      const { data: dashboard, error } = await supabaseAdmin.rpc("wedding_admin_dashboard", { _search: data.q, _status: data.status, _offset: (data.page - 1) * 25 });
      // Return diagnostics only after authentication; never include guest rows or credentials.
      if (error) return { authenticated: true as const, loadError: `Etapa: carregar convidados\nOperação: wedding_admin_dashboard\nCódigo: ${/^[A-Za-z0-9_]{1,40}$/.test(error.code) ? error.code : "indisponível"}\nNão foi possível carregar os convidados.` };
      const parsed = adminDashboardSchema.safeParse(dashboard);
      if (!parsed.success) return { authenticated: true as const, loadError: `Etapa: validar resposta do painel\n${parsed.error.issues.map((issue) => `${issue.path.join(".") || "resposta"}: ${issue.code}`).join("\n")}` };
      return { authenticated: true as const, dashboard: parsed.data };
    } catch {
      return { authenticated: true as const, loadError: "Etapa: conectar ao serviço de convidados\nNão foi possível concluir a conexão ou inicializar o serviço. Nenhum dado de convidado foi exibido." };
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