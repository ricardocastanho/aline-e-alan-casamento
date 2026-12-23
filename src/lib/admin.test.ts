import { test } from "node:test";
import assert from "node:assert/strict";
import { adminQuerySchema, confirmationPercentage, safeAdminSearch } from "./admin";

test("confirmation percentage includes both primary guests and companions", () => assert.equal(confirmationPercentage(3, 4), 75));
test("empty guest list has zero confirmation percentage", () => assert.equal(confirmationPercentage(0, 0), 0));
test("confirmation percentage rounds to a whole percent", () => assert.equal(confirmationPercentage(2, 3), 67));
test("invalid URL filters fall back to all guests and the first page", () => assert.deepEqual(safeAdminSearch({ status: "unknown", page: -3 }), { q: "", status: "all", page: 1 }));
test("server rejects unknown filters", () => assert.equal(adminQuerySchema.safeParse({ status: "unknown" }).success, false));
test("server rejects negative pagination offsets", () => assert.equal(adminQuerySchema.safeParse({ page: 0 }).success, false));