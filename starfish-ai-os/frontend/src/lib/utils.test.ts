import { describe, expect, it } from "vitest";

import { formatInrCompact } from "./utils";

describe("formatInrCompact", () => {
  it("uses lakh and crore", () => {
    expect(formatInrCompact(6_820_000)).toBe("₹ 68.2 L");
    expect(formatInrCompact(24_000_000)).toBe("₹ 2.4 Cr");
    expect(formatInrCompact(18_420)).toBe("₹ 18,420");
  });
});
