import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { adminDashboardSchema, adminQuerySchema } from "./admin";

// Match the stored names without invoking normalize_guest_name or any other RPC.
export function adminSearchPattern(value: string) {
  const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
  return `%${normalized.replace(/[\\%_]/g, "\\$&")}%`;
}

function checked<T extends { error: unknown; status: number; statusText: string }>(result: T, operation: string): T {
  if (result.error) throw new Error([
    "Etapa: carregar convidados",
    `Operação: ${operation}`,
    `Horário (UTC): ${new Date().toISOString()}`,
    `Status HTTP: ${result.status} ${result.statusText}`,
    `Erro completo: ${JSON.stringify(result.error, null, 2)}`,
  ].join("\n"));
  return result;
}

export async function loadAdminDashboard(client: SupabaseClient<Database>, query: z.infer<typeof adminQuerySchema>) {
  const countGuests = () => client.from("guests").select("id", { count: "exact", head: true });
  const filtered = () => {
    let request = client.from("guests").select("id", { count: "exact", head: true });
    if (query.q) request = request.ilike("normalized_name", adminSearchPattern(query.q));
    if (query.status !== "all") request = request.eq("confirmed", query.status === "confirmed");
    return request;
  };
  // Exact counts cover the full table, not just the API's first page.
  const counts = await Promise.all([countGuests(), countGuests().eq("is_companion", true), countGuests().eq("confirmed", true), filtered()]);
  const [total, companions, confirmed, matching] = counts.map((result) => {
    const count = checked(result, "guests: contagem exata").count;
    if (count === null) throw new Error("O serviço não retornou a contagem de convidados.");
    return count;
  });
  const rows: z.infer<typeof adminDashboardSchema>["rows"] = [];
  const offset = (query.page - 1) * 25;
  while (rows.length < 25 && offset + rows.length < matching) {
    let request = client.from("guests").select("id, name, is_companion, confirmed, rsvp_completed, host:guests!guests_host_guest_id_fkey(name)");
    if (query.q) request = request.ilike("normalized_name", adminSearchPattern(query.q));
    if (query.status !== "all") request = request.eq("confirmed", query.status === "confirmed");
    const result = checked(await request.order("name").order("id").range(offset + rows.length, offset + 24), "guests: lista e responsável pelo convite");
    if (!result.data?.length) break;
    for (const { host, ...guest } of result.data) {
      // Self-relation metadata can type this many-to-one result as an array.
      const parsedHost = z.union([z.object({ name: z.string() }), z.array(z.object({ name: z.string() })), z.null()]).parse(host);
      rows.push({ ...guest, host_name: (Array.isArray(parsedHost) ? parsedHost[0]?.name : parsedHost?.name) ?? null });
    }
    // Advance by actual rows received, even if the service caps responses below 25.
  }
  return adminDashboardSchema.parse({ stats: { total, primary_guests: total - companions, companions, confirmed, pending: total - confirmed }, matching, rows });
}