import {
  formatPeriodLabel,
  getPeriodRange,
  isCurrentOrFuturePeriod,
  shiftPeriod,
} from "./period";

describe("getPeriodRange", () => {
  it("starts the week on monday", () => {
    const { start, end } = getPeriodRange("week", new Date(2026, 11, 2));

    expect(start).toEqual(new Date(2026, 10, 30, 0, 0, 0, 0));
    expect(end).toEqual(new Date(2026, 11, 7, 0, 0, 0, 0));
  });

  it("keeps sunday in the week that started on monday", () => {
    const { start, end } = getPeriodRange("week", new Date(2026, 11, 6));

    expect(start).toEqual(new Date(2026, 10, 30));
    expect(end).toEqual(new Date(2026, 11, 7));
  });

  it("covers the whole month", () => {
    const { start, end } = getPeriodRange("month", new Date(2026, 11, 2));

    expect(start).toEqual(new Date(2026, 11, 1));
    expect(end).toEqual(new Date(2027, 0, 1));
  });

  it("covers the whole year", () => {
    const { start, end } = getPeriodRange("year", new Date(2026, 11, 2));

    expect(start).toEqual(new Date(2026, 0, 1));
    expect(end).toEqual(new Date(2027, 0, 1));
  });
});

describe("shiftPeriod", () => {
  it("moves one month back from a 31st", () => {
    const shifted = shiftPeriod("month", new Date(2026, 2, 31), -1);

    expect(shifted).toEqual(new Date(2026, 1, 1));
  });

  it("moves weeks and years", () => {
    expect(shiftPeriod("week", new Date(2026, 11, 2), -1)).toEqual(new Date(2026, 10, 25));
    expect(shiftPeriod("year", new Date(2026, 11, 2), -1)).toEqual(new Date(2025, 0, 1));
  });
});

describe("isCurrentOrFuturePeriod", () => {
  const now = new Date(2026, 11, 2, 15, 30);

  it("is true for the current period", () => {
    expect(isCurrentOrFuturePeriod("month", now, now)).toBe(true);
  });

  it("is true for a future period", () => {
    expect(isCurrentOrFuturePeriod("year", new Date(2027, 0, 1), now)).toBe(true);
  });

  it("is false for a past period", () => {
    expect(isCurrentOrFuturePeriod("week", new Date(2026, 10, 25), now)).toBe(false);
  });
});

describe("formatPeriodLabel", () => {
  it("labels a week inside the same year", () => {
    expect(formatPeriodLabel("week", new Date(2026, 11, 2))).toBe("30/11 – 06/12/2026");
  });

  it("labels a week that crosses the year", () => {
    expect(formatPeriodLabel("week", new Date(2026, 0, 1))).toBe("29/12/2025 – 04/01/2026");
  });

  it("labels months and years", () => {
    expect(formatPeriodLabel("month", new Date(2026, 11, 2))).toBe("dezembro de 2026");
    expect(formatPeriodLabel("year", new Date(2026, 11, 2))).toBe("2026");
  });
});
