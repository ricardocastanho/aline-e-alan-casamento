import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { adminDashboardSchema, adminQuerySchema } from "./admin";

export const getAdminDashboard = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => adminQuerySchema.parse(input))
  .handler(async ({ data }) => {
    const { hasAdminSession, isConfigured } = await import("./admin.server");
    if (!(await hasAdminSession())) return { authenticated: false as const, configured: isConfigured() };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: dashboard, error } = await supabaseAdmin.rpc("wedding_admin_dashboard", { _search: data.q, _status: data.status, _offset: (data.page - 1) * 25 });
    if (error) throw new Error("Não foi possível carregar os convidados. Tente novamente.");
    return { authenticated: true as const, dashboard: adminDashboardSchema.parse(dashboard) };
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