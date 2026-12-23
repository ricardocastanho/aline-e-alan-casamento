import { z } from "zod";

export const adminQuerySchema = z.object({
  q: z.string().trim().max(100).default(""),
  status: z.enum(["all", "confirmed", "pending"]).default("all"),
  page: z.number().int().min(1).max(10000).default(1),
});

export const adminDashboardSchema = z.object({
  stats: z.object({ total: z.number(), primary_guests: z.number(), companions: z.number(), confirmed: z.number(), pending: z.number() }),
  matching: z.number(),
  rows: z.array(z.object({ id: z.string(), name: z.string(), is_companion: z.boolean(), confirmed: z.boolean(), rsvp_completed: z.boolean(), host_name: z.string().nullable() })),
});

export function confirmationPercentage(confirmed: number, total: number) {
  return total === 0 ? 0 : Math.round((confirmed / total) * 100);
}

export function safeAdminSearch(search: { q?: string; status?: string; page?: number }) {
  return {
    q: (search.q ?? "").trim().slice(0, 100),
    status: search.status === "confirmed" || search.status === "pending" ? search.status : "all" as const,
    page: Math.min(10000, Math.max(1, Math.floor(Number(search.page) || 1))),
  };
}