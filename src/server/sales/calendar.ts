import { addDaysISO } from "@/lib/format";

/** Dias úteis no Brasil (fins de semana e feriados nacionais). Datas em AAAA-MM-DD. */

const FIXED = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easterISO(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Feriado nacional. Carnaval (segunda e terça) e Corpus Christi entram porque quase ninguém responde nesses dias. */
export function isHoliday(iso: string): boolean {
  if (FIXED.includes(iso.slice(5))) return true;
  const easter = easterISO(Number(iso.slice(0, 4)));
  return [-48, -47, -2, 60].some((d) => addDaysISO(easter, d) === iso);
}

export function isBusinessDay(iso: string): boolean {
  const dow = new Date(iso + "T12:00:00Z").getUTCDay();
  return dow !== 0 && dow !== 6 && !isHoliday(iso);
}

export function addBusinessDays(iso: string, n: number): string {
  let d = iso;
  for (let left = n; left > 0;) { d = addDaysISO(d, 1); if (isBusinessDay(d)) left--; }
  return d;
}
