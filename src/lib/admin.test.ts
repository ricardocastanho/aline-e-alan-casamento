import { test } from "node:test";
import assert from "node:assert/strict";
import { adminQuerySchema, confirmationPercentage, safeAdminSearch } from "./admin";
import { adminSessionMatches, isAdminMutationOrigin } from "./admin-session.server";
import { passwordMatches } from "./admin.server";

test("only the exact shared password is accepted", () => {
  assert.equal(passwordMatches("correct-test-password", "correct-test-password"), true);
  assert.equal(passwordMatches("wrong", "correct-test-password"), false);
  assert.equal(passwordMatches("", "correct-test-password"), false);
});
test("only authenticated sessions with the current password version are accepted", () => {
  assert.equal(adminSessionMatches({ authenticated: true, passwordVersion: "current" }, "current"), true);
  assert.equal(adminSessionMatches({}, "current"), false);
  assert.equal(adminSessionMatches({ authenticated: true, passwordVersion: "old" }, "current"), false);
});
test("preview iframe mutations need a matching Origin, and foreign origins are rejected", () => {
  assert.equal(isAdminMutationOrigin("https://invitation.example", "https://invitation.example", "cross-site"), true);
  assert.equal(isAdminMutationOrigin("https://attacker.example", "https://invitation.example", "same-origin"), false);
  assert.equal(isAdminMutationOrigin(undefined, "https://invitation.example", "cross-site"), false);
  assert.equal(isAdminMutationOrigin(undefined, "https://invitation.example", undefined), false);
});

test("confirmation percentage includes both primary guests and companions", () => assert.equal(confirmationPercentage(3, 4), 75));
test("empty guest list has zero confirmation percentage", () => assert.equal(confirmationPercentage(0, 0), 0));
test("confirmation percentage rounds to a whole percent", () => assert.equal(confirmationPercentage(2, 3), 67));
test("invalid URL filters fall back to all guests and the first page", () => assert.deepEqual(safeAdminSearch({ status: "unknown", page: -3 }), { q: "", status: "all", page: 1 }));
test("server rejects unknown filters", () => assert.equal(adminQuerySchema.safeParse({ status: "unknown" }).success, false));
test("server rejects negative pagination offsets", () => assert.equal(adminQuerySchema.safeParse({ page: 0 }).success, false));