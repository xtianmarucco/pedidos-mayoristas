import { describe, expect, it } from "vitest";

import { formatMoney } from "./money";

describe("formatMoney", () => {
  it("formats integer cents as Argentine pesos like the paper receipt", () => {
    expect(formatMoney(43_290_000)).toBe("$432.900,00");
  });

  it("drops the non-breaking space es-AR Intl puts after the sign", () => {
    const intl = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
    expect(intl.format(432_900)).toBe("$\u00a0432.900,00");
    expect(formatMoney(43_290_000)).not.toMatch(/\s/);
  });

  it("keeps the cents", () => {
    expect(formatMoney(950)).toBe("$9,50");
    expect(formatMoney(0)).toBe("$0,00");
  });

  it("formats negative amounts with a leading minus", () => {
    expect(formatMoney(-550)).toBe("-$5,50");
  });
});
