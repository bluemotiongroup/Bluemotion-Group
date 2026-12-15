import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deflateSync, crc32 } from "node:zlib";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { companies, mediaBookings, mediaPoints, mediaScreens, notifications } from "@/server/db/schema";
import { setProviderOverride } from "@/server/ai/router";
import type { ChatRequest } from "@/server/ai/providers/types";
import { setAsaasFetch } from "@/server/media/asaas";
import {
  bookingByToken, createBooking, creativeFor, expireUnpaid, handleAsaasEvent, playerSchedule, processPendingReviews,
  recordPlays, reviewBooking, salesStatus, saveScreen, savePoint, webhookTokenOk,
} from "@/server/media/bookings";
import { imageInfo } from "@/server/media/image";
import { buildLoop } from "@/app/tela/[token]/Player";
import { addDaysISO, todayISO } from "@/lib/format";
import { ScriptedProvider, makeUser, text, uid } from "../helpers";

/**
 * MÍDIA LED (0.8.0): venda automática ponta a ponta — reserva, regras, verificação da arte pela IA (roteirizada),
 * cobrança no Asaas (simulado sem rede), webhook, programação do player, comprovante de exibição e expiração.
 */
const db = () => getDb();
const tomorrow = () => addDaysISO(todayISO(), 1);

function png(w: number, h: number) {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h, 0x40);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

type Call = { method: string; url: string; headers: Record<string, string>; body: any };
let calls: Call[] = [];
let seq = 0;
function mockAsaas(opts: { failPayments?: boolean } = {}) {
  calls = [];
  setAsaasFetch((async (url: string, init: RequestInit) => {
    const c: Call = { method: String(init.method), url: String(url), headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : null };
    calls.push(c);
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (c.url.endsWith("/customers")) return ok({ id: `cus_${++seq}` });
    if (c.url.endsWith("/payments") && c.method === "POST") return opts.failPayments ? new Response(JSON.stringify({ errors: [{ description: "fora do ar" }] }), { status: 500 }) : ok({ id: `pay_${++seq}`, invoiceUrl: `https://www.asaas.com/i/${seq}`, status: "PENDING" });
    if (c.url.endsWith("/invoices")) return ok({ id: `inv_${++seq}`, status: "SCHEDULED" });
    if (c.method === "DELETE") return ok({ deleted: true });
    return new Response("{}", { status: 404 });
  }) as unknown as typeof fetch);
}

const approve = () => [text('{"decisao":"aprovado","o_que_anuncia":"Curso técnico","motivos":[],"regra":""}')];
const reject = () => [text('{"decisao":"recusado","o_que_anuncia":"Promoção de tênis","motivos":["Tênis são vendidos no shopping."],"regra":"artigos esportivos"}')];

let owner: Awaited<ReturnType<typeof makeUser>>;
let parkcity: string, mogi: string, centro: string;
const baseInput = (screenIds: string[], extra: Record<string, unknown> = {}) => ({
  screenIds, startDate: tomorrow(), weeks: 1, advertiserName: `Escola Técnica ${uid()}`, doc: "11.222.333/0001-81", email: "contato@escola.example",
  phone: "", category: "Educação (escolas, cursos, faculdades)", adDescription: "Matrículas abertas para o curso técnico de enfermagem.", acceptTerms: true, ...extra,
});

beforeAll(async () => {
  process.env.ASAAS_API_KEY = "$aact_hmlg_teste";
  process.env.ASAAS_WEBHOOK_TOKEN = "token-de-teste-com-mais-de-32-caracteres-123";
  process.env.ASAAS_ENV = "sandbox";
  owner = await makeUser("direcao", { name: "Dono Mídia" });
  const pts = await db().select().from(mediaPoints);
  parkcity = pts.find((p) => p.key === "parkcity-sumare")!.id;
  mogi = pts.find((p) => p.key === "shopping-mogi-mirim")!.id;
  centro = pts.find((p) => p.key === "centro-sumare")!.id;
});
afterAll(() => {
  for (const k of ["ASAAS_API_KEY", "ASAAS_WEBHOOK_TOKEN", "ASAAS_ENV", "ASAAS_NFSE_SERVICE_ID", "ASAAS_NFSE_SERVICE_NAME", "ASAAS_NFSE_TAXES"]) delete process.env[k];
  setAsaasFetch(null);
});
beforeEach(() => mockAsaas());
afterEach(() => setProviderOverride(null));

async function screen(pointId: string, w: number, h: number, price: string | null, loop = 30) {
  return saveScreen(db(), owner, null, { pointId, name: `Tela ${uid()}`, placement: "interna", widthPx: w, heightPx: h, slotSeconds: 15, loopSeconds: loop, openTime: "00:00", closeTime: "23:59", weeklyPrice: price, active: true });
}

describe("Pontos e telas", () => {
  it("os três pontos informados pelo proprietário existem, com a restrição do shopping ligada por padrão", async () => {
    const pts = await db().select().from(mediaPoints);
    expect(pts.map((p) => p.key).sort()).toEqual(["centro-sumare", "parkcity-sumare", "shopping-mogi-mirim"]);
    expect(pts.every((p) => p.applyShoppingRestriction)).toBe(true);
  });

  it("vendas só abrem com tela com preço, Asaas e IA; sem preço a tela não aparece", async () => {
    const st0 = await salesStatus(db());
    expect(st0.reasons.join()).toMatch(/IA/);
    setProviderOverride({ provider: new ScriptedProvider([]) });
    const semPreco = await screen(parkcity, 1920, 1080, null);
    await screen(parkcity, 1920, 1080, "500,00");
    const st = await salesStatus(db());
    expect(st.open).toBe(true);
    expect(st.sellableScreens).toBeGreaterThan(0);
    const { publicCatalog } = await import("@/server/media/bookings");
    const all = (await publicCatalog(db())).flatMap((p) => p.screens.map((s) => s.id));
    expect(all).not.toContain(semPreco.id);
    await expect(saveScreen(db(), await makeUser("comercial"), null, { pointId: parkcity, name: "x", placement: "interna", widthPx: 100, heightPx: 100 })).rejects.toThrow(/media.manage/);
  });
});

describe("Reserva pública e verificação", () => {
  it("recusa antes de criar: palavras proibidas, proporção errada, data passada, documento inválido", async () => {
    const s = await screen(parkcity, 1920, 1080, "300,00");
    const art = { bytes: png(1920, 1080) };
    await expect(createBooking(db(), baseInput([s.id], { adDescription: "Promoção de cerveja gelada no fim de semana" }), art)).rejects.toThrow(/bebidas alcoólicas/);
    await expect(createBooking(db(), baseInput([s.id], { adDescription: "Venha apostar na bet oficial do campeonato" }), art)).rejects.toThrow(/apostas/);
    await expect(createBooking(db(), baseInput([s.id]), { bytes: png(1080, 1920) })).rejects.toThrow(/proporção/);
    await expect(createBooking(db(), baseInput([s.id], { startDate: todayISO() }), art)).rejects.toThrow(/amanhã/);
    await expect(createBooking(db(), baseInput([s.id], { doc: "123" }), art)).rejects.toThrow(/CPF ou CNPJ/);
    await expect(createBooking(db(), baseInput([s.id]), { bytes: new Uint8Array([1, 2, 3]) })).rejects.toThrow(/PNG, JPG/);
  });

  it("aprovada pela IA: cria cliente e cobrança no Asaas (Pix, boleto ou cartão) e aguarda pagamento", async () => {
    const p = new ScriptedProvider([approve]);
    setProviderOverride({ provider: p });
    const s = await screen(parkcity, 1920, 1080, "500,00");
    const b = await createBooking(db(), baseInput([s.id], { weeks: 2 }), { bytes: png(1920, 1080) });
    expect(b).toMatchObject({ status: "em_analise", totalCents: 100_000, weeks: 2, endDate: addDaysISO(tomorrow(), 13) });
    expect(await reviewBooking(db(), b.id)).toBe("aprovado");

    const req = p.requests[0] as ChatRequest;
    expect(req.system).toContain("PROIBIDO NESTAS TELAS");
    expect(req.system).toContain("alimentos, bebidas e qualquer produto de supermercado");
    expect(req.messages[0].content.some((c) => c.type === "image")).toBe(true);

    const [cust, pay] = calls;
    expect(cust.url).toBe("https://api-sandbox.asaas.com/v3/customers");
    expect(cust.headers).toMatchObject({ access_token: "$aact_hmlg_teste", "user-agent": expect.stringContaining("BluemotionOS") });
    expect(cust.body).toMatchObject({ cpfCnpj: "11222333000181" });
    expect(pay.body).toMatchObject({ billingType: "UNDEFINED", value: 1000, externalReference: b.id, dueDate: addDaysISO(todayISO(), 2) });
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    expect(row).toMatchObject({ status: "aguardando_pagamento", invoiceUrl: expect.stringContaining("asaas.com") });
    const v = await bookingByToken(db(), row.publicToken);
    expect(v?.phase).toBe("aguardando_pagamento");
  });

  it("recusada pela IA: encerra com o motivo e nada é cobrado", async () => {
    setProviderOverride({ provider: new ScriptedProvider([reject]) });
    const s = await screen(mogi, 1080, 1920, "200,00");
    const b = await createBooking(db(), baseInput([s.id], { category: "Outros serviços", adDescription: "Serviço de personalização de tênis esportivos" }), { bytes: png(1080, 1920) });
    expect(await reviewBooking(db(), b.id)).toBe("recusado");
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    expect(row.status).toBe("recusado");
    expect((row.review as { motivos: string[] }).motivos[0]).toMatch(/vendidos no shopping/);
    expect(calls).toHaveLength(0);
  });

  it("sem IA ou com resposta ilegível, continua em análise; o worker tenta de novo", async () => {
    setProviderOverride({ provider: new ScriptedProvider([() => [text("não sei")]]) });
    const s = await screen(centro, 1920, 1080, "800,00");
    const b = await createBooking(db(), baseInput([s.id]), { bytes: png(1920, 1080) });
    expect(await reviewBooking(db(), b.id)).toBe("pendente");
    setProviderOverride({ provider: new ScriptedProvider([approve]) });
    const r = await processPendingReviews(db(), 50);
    expect(r.aprovado).toBeGreaterThanOrEqual(1);
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    expect(row.status).toBe("aguardando_pagamento");
    expect(row.reviewAttempts).toBe(1);
  });

  it("ponto sem a restrição do shopping: a lista de produtos do shopping não entra na verificação", async () => {
    const p = new ScriptedProvider([approve]);
    setProviderOverride({ provider: p });
    const pt = (await db().select().from(mediaPoints).where(eq(mediaPoints.id, centro)))[0];
    await savePoint(db(), owner, centro, { ...pt, description: pt.description ?? "", applyShoppingRestriction: false });
    const s = await screen(centro, 1920, 1080, "800,00");
    const b = await createBooking(db(), baseInput([s.id]), { bytes: png(1920, 1080) });
    await reviewBooking(db(), b.id);
    expect(p.requests[0].system).not.toContain("PROIBIDO NESTAS TELAS");
    expect(p.requests[0].system).toContain("bebidas alcoólicas"); // as regras gerais continuam
    await savePoint(db(), owner, centro, { ...pt, description: pt.description ?? "", applyShoppingRestriction: true });
  });

  it("não vende a mesma vaga duas vezes: o ciclo de 30 s com inserção de 15 s tem 2 vagas", async () => {
    setProviderOverride({ provider: new ScriptedProvider([]) });
    const s = await screen(parkcity, 1920, 1080, "100,00", 30);
    await createBooking(db(), baseInput([s.id]), { bytes: png(1920, 1080) });
    await createBooking(db(), baseInput([s.id]), { bytes: png(1920, 1080) });
    await expect(createBooking(db(), baseInput([s.id]), { bytes: png(1920, 1080) })).rejects.toThrow(/Sem vaga/);
    // Em outro período ainda há vaga.
    await expect(createBooking(db(), baseInput([s.id], { startDate: addDaysISO(tomorrow(), 14) }), { bytes: png(1920, 1080) })).resolves.toBeTruthy();
  });
});

describe("Pagamento, player e comprovante", () => {
  async function paidBooking() {
    setProviderOverride({ provider: new ScriptedProvider([approve]) });
    const s = await screen(parkcity, 1920, 1080, "250,00");
    const b = await createBooking(db(), baseInput([s.id]), { bytes: png(1920, 1080) });
    await reviewBooking(db(), b.id);
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    return { s, b: row };
  }

  it("webhook: token obrigatório; pagamento confirma a reserva, cria o cliente no CRM e avisa a direção; evento repetido é ignorado", async () => {
    const { b } = await paidBooking();
    expect(webhookTokenOk(null)).toBe(false);
    expect(webhookTokenOk("errado")).toBe(false);
    expect(webhookTokenOk(process.env.ASAAS_WEBHOOK_TOKEN!)).toBe(true);
    const evt = { id: `evt_${uid()}`, event: "PAYMENT_RECEIVED", payment: { id: b.asaasPaymentId!, value: 250 } };
    expect((await handleAsaasEvent(db(), evt)).result).toBe("pago");
    expect((await handleAsaasEvent(db(), evt)).result).toBe("duplicado");
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    expect(row).toMatchObject({ status: "pago", paidCents: 25_000, invoiceStatus: "nao_configurada" });
    const [c] = await db().select().from(companies).where(eq(companies.id, row.companyId!));
    expect(c).toMatchObject({ status: "client", createdVia: "integration", cnpj: "11222333000181" });
    const n = await db().select().from(notifications).where(and(eq(notifications.userId, owner.userId!), eq(notifications.entityId, b.id)));
    expect(n.map((x) => x.title).join("|")).toMatch(/Anúncio vendido: R\$\s250,00/);
    expect((await handleAsaasEvent(db(), { id: `evt_${uid()}`, event: "PAYMENT_RECEIVED", payment: { id: "pay_de_outra_origem" } })).result).toBe("ignorado");
  });

  it("com a configuração fiscal definida, agenda a nota fiscal no Asaas", async () => {
    process.env.ASAAS_NFSE_SERVICE_ID = "srv_1";
    process.env.ASAAS_NFSE_SERVICE_NAME = "Veiculação de publicidade";
    process.env.ASAAS_NFSE_TAXES = JSON.stringify({ retainIss: false, iss: 2, cofins: 0, csll: 0, inss: 0, ir: 0, pis: 0 });
    const { b } = await paidBooking();
    await handleAsaasEvent(db(), { id: `evt_${uid()}`, event: "PAYMENT_CONFIRMED", payment: { id: b.asaasPaymentId!, value: 250 } });
    const inv = calls.find((c) => c.url.endsWith("/invoices"))!;
    expect(inv.body).toMatchObject({ payment: b.asaasPaymentId, municipalServiceId: "srv_1", value: 250, taxes: { iss: 2 } });
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    expect(row.invoiceStatus).toBe("agendada");
    delete process.env.ASAAS_NFSE_SERVICE_ID; delete process.env.ASAAS_NFSE_SERVICE_NAME; delete process.env.ASAAS_NFSE_TAXES;
  });

  it("o player só mostra anúncio pago no período, registra exibições e serve a arte só para quem pode", async () => {
    const { s, b } = await paidBooking();
    await handleAsaasEvent(db(), { id: `evt_${uid()}`, event: "PAYMENT_RECEIVED", payment: { id: b.asaasPaymentId!, value: 250 } });
    const [scr] = await db().select().from(mediaScreens).where(eq(mediaScreens.id, s.id));
    expect((await playerSchedule(db(), scr.playerToken))!.ads).toHaveLength(0); // começa amanhã
    await db().update(mediaBookings).set({ startDate: todayISO() }).where(eq(mediaBookings.id, b.id));
    const sched = (await playerSchedule(db(), scr.playerToken))!;
    expect(sched.ads.map((a) => a.bookingId)).toEqual([b.id]);
    expect(sched.capacity).toBe(2);
    expect(await playerSchedule(db(), "token-que-nao-existe-123456")).toBeNull();

    expect(await recordPlays(db(), scr.playerToken, [{ bookingId: b.id, plays: 4 }, { bookingId: "00000000-0000-0000-0000-000000000000", plays: 9 }])).toBe(4);
    await recordPlays(db(), scr.playerToken, [{ bookingId: b.id, plays: 3 }]);
    const v = await bookingByToken(db(), b.publicToken);
    expect(v?.phase).toBe("no_ar");
    expect(v?.plays.reduce((a, p) => a + p.plays, 0)).toBe(7);

    expect(await creativeFor(db(), b.id, scr.playerToken, false)).toBeTruthy();
    expect(await creativeFor(db(), b.id, b.publicToken, false)).toBeTruthy();
    expect(await creativeFor(db(), b.id, "outro-token-qualquer-123", false)).toBeNull();
    expect(await creativeFor(db(), b.id, null, true)).toBeTruthy();
  });

  it("sem pagamento até o dia seguinte ao vencimento, a reserva expira, a vaga volta e a cobrança é removida", async () => {
    const { b } = await paidBooking();
    await db().update(mediaBookings).set({ paymentDueDate: addDaysISO(todayISO(), -3) }).where(eq(mediaBookings.id, b.id));
    calls = [];
    await expireUnpaid(db());
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    expect(row.status).toBe("expirado");
    expect(calls.some((c) => c.method === "DELETE" && c.url.endsWith(`/payments/${b.asaasPaymentId}`))).toBe(true);
    // Pagou atrasado e ainda há vaga: volta como paga.
    expect((await handleAsaasEvent(db(), { id: `evt_${uid()}`, event: "PAYMENT_RECEIVED", payment: { id: b.asaasPaymentId!, value: 250 } })).result).toBe("pago");
  });

  it("falha do Asaas ao cobrar: fica aprovada em análise e a cobrança é criada na passagem seguinte", async () => {
    mockAsaas({ failPayments: true });
    setProviderOverride({ provider: new ScriptedProvider([approve]) });
    const s = await screen(mogi, 1080, 1920, "150,00");
    const b = await createBooking(db(), baseInput([s.id]), { bytes: png(1080, 1920) });
    expect(await reviewBooking(db(), b.id)).toBe("pendente");
    mockAsaas();
    await processPendingReviews(db(), 50);
    const [row] = await db().select().from(mediaBookings).where(eq(mediaBookings.id, b.id));
    expect(row.status).toBe("aguardando_pagamento");
  });
});

describe("Peças auxiliares", () => {
  it("lê dimensões de PNG, JPEG e WebP pelo cabeçalho", () => {
    expect(imageInfo(png(640, 360))).toEqual({ mime: "image/png", width: 640, height: 360 });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0x38, 0x07, 0x80, 0x03, 0, 0, 0, 0, 0, 0]);
    expect(imageInfo(jpeg)).toEqual({ mime: "image/jpeg", width: 1920, height: 1080 });
    const webp = new Uint8Array(30); webp.set(Buffer.from("RIFF"), 0); webp.set(Buffer.from("WEBPVP8X"), 8);
    webp[24] = 0x7f; webp[25] = 0x07; webp[27] = 0x37; webp[28] = 0x04; // 1920×1080 (valores - 1)
    expect(imageInfo(webp)).toEqual({ mime: "image/webp", width: 1920, height: 1080 });
  });

  it("o ciclo do player distribui os anúncios e preenche as vagas livres com 'Anuncie aqui'", () => {
    const ads = [{ bookingId: "a", image: "" }, { bookingId: "b", image: "" }];
    expect(buildLoop(ads, 4)).toEqual(["a", null, "b", null]);
    expect(buildLoop([], 3)).toEqual([null, null, null]);
    expect(buildLoop(ads, 2)).toEqual(["a", "b"]);
  });

  it("dados da reserva não ficam expostos sem o token", async () => {
    expect(await bookingByToken(db(), "token-inexistente")).toBeNull();
    const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(mediaBookings);
    expect(n).toBeGreaterThan(0);
  });
});
