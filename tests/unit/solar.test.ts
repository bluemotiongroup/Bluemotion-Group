import { describe, expect, it } from "vitest";
import { daylight, saoPauloAt, sunDirection, sunPosition } from "@/lib/solar";

const deg = (r: number) => (r * 180) / Math.PI;

describe("Sol de São Paulo (luz da sede)", () => {
  it("no solstício de verão, ao meio-dia solar, o sol fica praticamente a pino", () => {
    // Meio-dia solar na Faria Lima (lon -46,68°) ≈ 12h07 local (15h07 UTC) em 21/12
    const { elevation } = sunPosition(new Date(Date.UTC(2026, 11, 21, 15, 7)));
    expect(deg(elevation)).toBeGreaterThan(86);
  });

  it("no solstício de inverno, ao meio-dia, o sol está ao norte, a uns 43° de altura", () => {
    const { elevation, azimuth } = sunPosition(new Date(Date.UTC(2026, 5, 21, 15, 7)));
    expect(deg(elevation)).toBeGreaterThan(41);
    expect(deg(elevation)).toBeLessThan(45);
    expect(Math.min(deg(azimuth), 360 - deg(azimuth))).toBeLessThan(3); // norte
  });

  it("de manhã o sol nasce a leste e à meia-noite está abaixo do horizonte", () => {
    const morning = sunPosition(saoPauloAt(7, new Date(Date.UTC(2026, 2, 20, 12))));
    expect(deg(morning.azimuth)).toBeGreaterThan(60);
    expect(deg(morning.azimuth)).toBeLessThan(120);
    expect(deg(morning.elevation)).toBeGreaterThan(0);
    expect(deg(sunPosition(saoPauloAt(0, new Date(Date.UTC(2026, 2, 20, 12)))).elevation)).toBeLessThan(-30);
  });

  it("na cena, a frente do prédio (+z) é o norte e o leste fica em -x", () => {
    const noonWinter = sunDirection(new Date(Date.UTC(2026, 5, 21, 15, 7)));
    expect(noonWinter[2]).toBeGreaterThan(0.6);
    const morning = sunDirection(saoPauloAt(7.5, new Date(Date.UTC(2026, 2, 20, 12))));
    expect(morning[0]).toBeLessThan(-0.5);
    expect(Math.hypot(...noonWinter)).toBeCloseTo(1, 6);
  });

  it("a luz do dia vai de 0 à noite a 1 com o sol alto, sem saltos", () => {
    expect(daylight(-0.3)).toBe(0);
    expect(daylight(0.4)).toBe(1);
    expect(daylight(0)).toBeGreaterThan(0.6); // pôr do sol ainda é claro
    expect(daylight(0)).toBeLessThan(0.9);
    expect(daylight((-6 * Math.PI) / 180)).toBeLessThan(0.4); // crepúsculo civil
  });

  it("saoPauloAt devolve a hora local de São Paulo (UTC-3)", () => {
    const d = saoPauloAt(9.5, new Date(Date.UTC(2026, 11, 17, 4)));
    expect(d.toISOString()).toBe("2026-12-17T12:30:00.000Z");
  });
});
