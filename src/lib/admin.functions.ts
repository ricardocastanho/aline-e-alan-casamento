import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { adminQuerySchema } from "./admin";

export const getAdminDashboard = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => adminQuerySchema.parse(input))
  .handler(async ({ data }) => {
    const { hasAdminSession, isConfigured } = await import("./admin.server");
    if (!(await hasAdminSession())) return { authenticated: false as const, configured: isConfigured() };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { loadAdminDashboard } = await import("./admin-data.server");
      return { authenticated: true as const, dashboard: await loadAdminDashboard(supabaseAdmin, data) };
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