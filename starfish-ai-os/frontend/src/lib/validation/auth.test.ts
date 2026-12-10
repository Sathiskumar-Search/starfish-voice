import { describe, expect, it } from "vitest";

import { loginSchema, safeNextPath } from "./auth";

describe("loginSchema", () => {
  it("normalises email", () => {
    const r = loginSchema.parse({ email: "  CEO@Example.com ", password: "longenough" });
    expect(r.email).toBe("ceo@example.com");
  });
  it("rejects short passwords and bad emails", () => {
    expect(loginSchema.safeParse({ email: "nope", password: "longenough" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(false);
  });
});

describe("safeNextPath", () => {
  it.each([
    [null, "/"],
    ["/approvals", "/approvals"],
    ["https://evil.example", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
  ])("%s -> %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});
