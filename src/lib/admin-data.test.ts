import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { loadAdminDashboard, adminSearchPattern } from "./admin-data.server";

function fixture(options: { empty?: boolean; fail?: boolean } = {}) {
  const requests: URL[] = [];
  const client = createClient<Database>("https://table-test.example", "test-key", {
    auth: { persistSession: false },
    global: { fetch: async (input, init) => {
      const url = new URL(String(input));
      requests.push(url);
      assert.equal(url.pathname, "/rest/v1/guests", "dashboard must read tables, never RPCs");
      if (options.fail) return new Response(JSON.stringify({ code: "TEST_ERROR", message: "table read failed" }), { status: 500 });
      const filtered = url.searchParams.has("normalized_name") || url.searchParams.get("confirmed") === "eq.false";
      const count = options.empty ? 0 : url.searchParams.has("is_companion") ? 400 : url.searchParams.get("confirmed") === "eq.true" ? 900 : filtered ? 27 : 1400;
      if (init?.method === "HEAD") return new Response(null, { headers: { "content-range": `*/${count}` } });
      if (url.searchParams.has("id")) return new Response(JSON.stringify([{ id: "host-id", name: "Host guest" }]), { headers: { "content-type": "application/json" } });
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const length = Math.min(2, Number(url.searchParams.get("limit") ?? 25), count - offset);
      const rows = Array.from({ length: Math.max(0, length) }, (_, index) => ({ id: `guest-${offset + index}`, name: `Guest ${offset + index}`, is_companion: true, confirmed: false, rsvp_completed: true, host_guest_id: "host-id" }));
      return new Response(JSON.stringify(rows), { headers: { "content-type": "application/json" } });
    } },
  });
  return { client, requests };
}

test("dashboard builds complete totals beyond 1000 rows and fills a page despite a smaller API cap", async () => {
  const { client, requests } = fixture();
  const dashboard = await loadAdminDashboard(client, { q: "", status: "all", page: 1 });
  assert.deepEqual(dashboard.stats, { total: 1400, primary_guests: 1000, companions: 400, confirmed: 900, pending: 500 });
  assert.equal(dashboard.rows.length, 25);
  assert.equal(dashboard.rows[24]?.id, "guest-24");
  assert.equal(dashboard.rows[0]?.host_name, "Host guest");
  assert.ok(requests.filter((url) => url.searchParams.has("order") && !url.searchParams.has("id")).every((url) => url.searchParams.get("order") === "name.asc,id.asc"));
  assert.ok(requests.every((url) => !url.searchParams.get("select")?.includes("!")), "host lookup must not depend on cached relationships");
});

test("name and pending filters apply to count and rows without changing overall totals", async () => {
  const { client, requests } = fixture();
  const dashboard = await loadAdminDashboard(client, { q: "  JÓSE   Silva ", status: "pending", page: 2 });
  assert.equal(dashboard.matching, 27);
  assert.equal(dashboard.stats.total, 1400);
  assert.equal(dashboard.rows.length, 2);
  assert.equal(dashboard.rows[0]?.id, "guest-25");
  const filtered = requests.filter((url) => url.searchParams.has("normalized_name"));
  assert.equal(filtered.length, 2);
  assert.ok(filtered.every((url) => url.searchParams.get("normalized_name") === "ilike.%jose silva%" && url.searchParams.get("confirmed") === "eq.false"));
});

test("empty tables produce a zero dashboard without a list read", async () => {
  const { client, requests } = fixture({ empty: true });
  const dashboard = await loadAdminDashboard(client, { q: "", status: "all", page: 1 });
  assert.equal(dashboard.stats.total, 0);
  assert.deepEqual(dashboard.rows, []);
  assert.equal(requests.length, 4);
});

test("table errors fail the dashboard rather than displaying false zero totals", async () => {
  const { client } = fixture({ fail: true });
  await assert.rejects(loadAdminDashboard(client, { q: "", status: "all", page: 1 }), /TEST_ERROR/);
});

test("search treats percent and underscore as literal guest-name characters", () => {
  assert.equal(adminSearchPattern("Éva_100%"), "%eva\\_100\\%%");
});
