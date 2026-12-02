import { formatDateInput, parseDateInput, parseDecimalInput } from "./recordForm";

describe("parseDecimalInput", () => {
  it("accepts comma and dot decimals", () => {
    expect(parseDecimalInput("5,50")).toBe("5.50");
    expect(parseDecimalInput("5.5")).toBe("5.50");
  });

  it("rejects empty, zero and non numeric values", () => {
    expect(parseDecimalInput("")).toBeNull();
    expect(parseDecimalInput("0")).toBeNull();
    expect(parseDecimalInput("abc")).toBeNull();
  });

  it("respects the decimal places limit", () => {
    expect(parseDecimalInput("1,234", 2)).toBeNull();
    expect(parseDecimalInput("1,234", 3)).toBe("1.234");
  });
});

describe("parseDateInput", () => {
  it("parses a dd/mm/yyyy date at noon", () => {
    expect(parseDateInput("01/12/2026")).toEqual(new Date(2026, 11, 1, 12));
  });

  it("rejects invalid dates and formats", () => {
    expect(parseDateInput("31/02/2026")).toBeNull();
    expect(parseDateInput("1/12/2026")).toBeNull();
    expect(parseDateInput("2026-12-01")).toBeNull();
  });
});

describe("formatDateInput", () => {
  it("formats a date as dd/mm/yyyy", () => {
    expect(formatDateInput(new Date(2026, 0, 5))).toBe("05/01/2026");
  });
});
