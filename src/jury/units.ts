export const MM_PER_INCH = 25.4;

export type Unit = 'mm' | 'in';

export function mmToIn(mm: number): number {
  return mm / MM_PER_INCH;
}

export function inToMm(inches: number): number {
  return inches * MM_PER_INCH;
}

/** Format a millimetre amount in the chosen unit. */
export function formatRain(mm: number, unit: Unit): string {
  if (unit === 'mm') {
    const digits = mm < 1 ? 1 : 0;
    return `${mm.toFixed(digits)} mm`;
  }
  const inches = mmToIn(mm);
  const digits = inches < 0.1 ? 3 : 2;
  return `${inches.toFixed(digits)} in`;
}
