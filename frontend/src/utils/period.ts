export type PeriodKind = "week" | "month" | "year";

export type PeriodRange = {
  start: Date;
  end: Date;
};

const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function formatDayMonth(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");

  return `${day}/${month}`;
}

function formatDayMonthYear(date: Date): string {
  return `${formatDayMonth(date)}/${date.getFullYear()}`;
}

export function getPeriodRange(kind: PeriodKind, reference: Date): PeriodRange {
  const year = reference.getFullYear();
  const month = reference.getMonth();

  if (kind === "week") {
    const daysSinceMonday = (reference.getDay() + 6) % 7;
    const start = new Date(year, month, reference.getDate() - daysSinceMonday);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);

    return { start, end };
  }

  if (kind === "month") {
    return { start: new Date(year, month, 1), end: new Date(year, month + 1, 1) };
  }

  return { start: new Date(year, 0, 1), end: new Date(year + 1, 0, 1) };
}

export function shiftPeriod(kind: PeriodKind, reference: Date, delta: number): Date {
  const year = reference.getFullYear();

  if (kind === "week") {
    return new Date(year, reference.getMonth(), reference.getDate() + delta * 7);
  }

  if (kind === "month") {
    return new Date(year, reference.getMonth() + delta, 1);
  }

  return new Date(year + delta, 0, 1);
}

export function isCurrentOrFuturePeriod(kind: PeriodKind, reference: Date, now: Date): boolean {
  return getPeriodRange(kind, reference).start.getTime() >= getPeriodRange(kind, now).start.getTime();
}

export function formatPeriodLabel(kind: PeriodKind, reference: Date): string {
  if (kind === "month") {
    return `${MONTH_NAMES[reference.getMonth()]} de ${reference.getFullYear()}`;
  }

  if (kind === "year") {
    return String(reference.getFullYear());
  }

  const { start, end } = getPeriodRange("week", reference);
  const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);

  if (start.getFullYear() === lastDay.getFullYear()) {
    return `${formatDayMonth(start)} – ${formatDayMonthYear(lastDay)}`;
  }

  return `${formatDayMonthYear(start)} – ${formatDayMonthYear(lastDay)}`;
}
