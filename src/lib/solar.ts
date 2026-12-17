/**
 * Posição do sol (algoritmo simplificado da NOAA/Almanaque Náutico, erro de alguns décimos de grau),
 * usada para iluminar a sede na hora real de São Paulo. Função pura, testada.
 */

export const SAO_PAULO = { lat: -23.5868, lon: -46.6823 } as const; // Av. Brigadeiro Faria Lima

const RAD = Math.PI / 180;

/** Elevação (acima do horizonte) e azimute (a partir do norte, no sentido do leste), em radianos. */
export function sunPosition(date: Date, lat: number = SAO_PAULO.lat, lon: number = SAO_PAULO.lon): { elevation: number; azimuth: number } {
  const n = date.getTime() / 86_400_000 + 2440587.5 - 2451545.0; // dias desde J2000.0
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = ((18.697374558 + 24.06570982441908 * n) % 24 + 24) % 24; // horas
  const H = (gmst * 15 + lon) * RAD - ra; // ângulo horário
  const phi = lat * RAD;
  const elevation = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const azimuth = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(phi) - Math.cos(dec) * Math.sin(phi) * Math.cos(H));
  return { elevation, azimuth: (azimuth + 2 * Math.PI) % (2 * Math.PI) };
}

/**
 * Direção do sol na cena da sede. A frente do prédio (+z) dá para o norte, de onde vem o sol em São Paulo;
 * com y para cima, o eixo x aponta para o oeste. Devolve um vetor unitário [x, y, z].
 */
export function sunDirection(date: Date): [number, number, number] {
  const { elevation: h, azimuth: a } = sunPosition(date);
  const e = Math.cos(h) * Math.sin(a), nn = Math.cos(h) * Math.cos(a), u = Math.sin(h);
  return [-e, u, nn];
}

/** Quanto de luz do dia há (0 noite fechada … 1 dia claro), com crepúsculo suave entre -12° e +6° de elevação. */
export function daylight(elevation: number) {
  const deg = elevation / RAD;
  const x = Math.min(1, Math.max(0, (deg + 12) / 18));
  return x * x * (3 - 2 * x);
}

/** Data de hoje em São Paulo (UTC-3, sem horário de verão desde 2019) numa hora local escolhida. */
export function saoPauloAt(hour: number, base: Date = new Date()): Date {
  const local = new Date(base.getTime() - 3 * 3_600_000);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  return new Date(Date.UTC(y, m, d, 0, 0, 0) + (hour + 3) * 3_600_000);
}
