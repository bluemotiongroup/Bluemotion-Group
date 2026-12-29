import { describe, expect, it } from "vitest";
import { addBusinessDays, easterISO, isBusinessDay, isHoliday } from "@/server/sales/calendar";
import { asksIfAi, draftProblems, leadScore, nextMove, similarity } from "@/server/sales/rules";
import { parseRecipient, weekStart } from "@/server/sales/messages";

const base = { stageKey: "lead", stageKind: "open", nextActionDate: null as string | null, optedOut: false, today: "2027-01-12" };
const sent = (day: string, extra: Record<string, unknown> = {}) => ({ status: "enviada" as const, kind: "primeiro_contato" as const, sentAt: new Date(`${day}T12:00:00Z`), repliedAt: null, replyOutcome: null, replyText: null, ...extra });

describe("Dias úteis", () => {
  it("conhece fim de semana, feriados fixos e móveis", () => {
    expect(easterISO(2027)).toBe("2027-03-28");
    expect(isHoliday("2027-01-01")).toBe(true);
    expect(isHoliday("2027-02-09")).toBe(true); // terça de carnaval
    expect(isHoliday("2027-03-26")).toBe(true); // Sexta-feira Santa
    expect(isBusinessDay("2027-01-09")).toBe(false);
    expect(isBusinessDay("2027-01-11")).toBe(true);
    expect(addBusinessDays("2026-12-30", 3)).toBe("2027-01-05"); // pula 01/01 e o fim de semana
    expect(weekStart("2027-01-10")).toBe("2027-01-04"); // domingo pertence à semana anterior
    expect(weekStart("2027-01-11")).toBe("2027-01-11");
  });
});

describe("Próximo passo de cada empresa", () => {
  it("lead sem mensagem recebe o primeiro contato, respeitando data marcada, descadastro e mensagem em aberto", () => {
    expect(nextMove({ ...base, messages: [] })).toMatchObject({ kind: "primeiro_contato", step: 1 });
    expect(nextMove({ ...base, nextActionDate: "2027-01-20", messages: [] })).toHaveProperty("blocked");
    expect(nextMove({ ...base, optedOut: true, messages: [] })).toHaveProperty("blocked");
    expect(nextMove({ ...base, messages: [{ ...sent("2027-01-01"), status: "pendente", sentAt: null }] })).toHaveProperty("blocked");
    expect(nextMove({ ...base, stageKind: "lost", messages: [] })).toHaveProperty("blocked");
  });
  it("sem resposta: dois retornos nas datas marcadas e depois para", () => {
    const w = { ...base, stageKey: "primeiro_contato", nextActionDate: "2027-01-12" };
    expect(nextMove({ ...w, nextActionDate: "2027-01-13", messages: [sent("2027-01-07")] })).toEqual({ blocked: "Aguardando resposta" });
    expect(nextMove({ ...w, messages: [sent("2027-01-07")] })).toMatchObject({ kind: "retorno", step: 2 });
    expect(nextMove({ ...w, messages: [sent("2027-01-07"), sent("2027-01-09")] })).toMatchObject({ kind: "retorno", step: 3 });
    expect(nextMove({ ...w, messages: [sent("2027-01-05"), sent("2027-01-07"), sent("2027-01-09")] })).toHaveProperty("blocked");
  });
  it("quem respondeu vem primeiro; recusa e reunião não recebem mensagem; pergunta sobre IA vai para uma pessoa", () => {
    const w = { ...base, stageKey: "em_negociacao" };
    const r = (extra: object) => [sent("2027-01-07", { repliedAt: new Date(), ...extra })];
    expect(nextMove({ ...w, messages: r({ replyText: "Pode me contar mais?" }) })).toMatchObject({ kind: "resposta" });
    expect(nextMove({ ...w, messages: r({ replyText: "Isso é um robô falando?" }) })).toHaveProperty("blocked");
    expect(nextMove({ ...w, messages: r({ replyOutcome: "sem_interesse" }) })).toHaveProperty("blocked");
    expect(nextMove({ ...w, messages: r({ replyOutcome: "reuniao" }) })).toHaveProperty("blocked");
    expect(nextMove({ ...w, nextActionDate: "2027-02-01", messages: r({ replyOutcome: "mais_tarde" }) })).toHaveProperty("blocked");
    expect(nextMove({ ...w, nextActionDate: "2027-01-12", messages: r({ replyOutcome: "mais_tarde" }) })).toMatchObject({ kind: "retomada" });
    // Depois da resposta, a contagem de mensagens sem retorno recomeça.
    expect(nextMove({ ...w, nextActionDate: "2027-01-12", messages: [...r({}), sent("2027-01-09", { kind: "resposta" })] })).toMatchObject({ kind: "retorno", step: 2 });
  });
  it("reunião, briefing, proposta em preparação e fechamento ficam com a equipe", () => {
    for (const stageKey of ["reuniao_agendada", "briefing", "proposta_preparacao", "negociacao_final"]) expect(nextMove({ ...base, stageKey, nextActionDate: "2027-01-01", messages: [] })).toHaveProperty("blocked");
    expect(nextMove({ ...base, stageKey: "proposta_enviada", nextActionDate: "2027-01-01", messages: [] })).toMatchObject({ kind: "retomada" });
  });
  it("prioriza empresa estratégica, com e-mail e gatilho confirmado", () => {
    const x = { isStrategic: false, email: null, website: "https://a.com.br", phone: null, hasTrigger: false, valueCents: null };
    expect(leadScore({ ...x, isStrategic: true, hasTrigger: true })).toBeGreaterThan(leadScore({ ...x, email: "a@a.com.br" }));
    expect(leadScore({ ...x, email: "a@a.com.br" })).toBeGreaterThan(leadScore(x));
  });
});

describe("O que o texto do agente pode dizer", () => {
  const ok = "Olá, equipe da Construtora Horizonte. Vi que o Residencial das Águas foi lançado em março, em Sumaré, e imagino que o estande esteja no auge das visitas. A Bluemotion cuida da experiência do comprador no estande, do vídeo ao painel de LED. Podemos conversar 15 minutos nesta semana?";
  const d = { kind: "primeiro_contato" as const, channel: "email" as const, subject: "Estande do Residencial das Águas", body: ok, company: "Construtora Horizonte Ltda" };
  it("aceita um texto próprio e recusa preço, desconto, promessa, anexo, link, campo vazio e texto sem a empresa", () => {
    expect(draftProblems(d)).toEqual([]);
    for (const extra of [" Sai por R$ 1.000 por mês.", " Damos um desconto especial.", " Garantimos mais vendas.", " Aumentamos em 30% as visitas.", " Segue em anexo o portfólio.", " Veja em https://exemplo.com.", " Falo com [nome do responsável]?"]) {
      expect(draftProblems({ ...d, body: ok + extra }), extra).toHaveLength(1);
    }
    expect(draftProblems({ ...d, body: ok.replace("Construtora Horizonte", "empresa") })).toHaveLength(1);
    expect(draftProblems({ ...d, subject: null })).toHaveLength(1);
    expect(draftProblems({ ...d, channel: "telefone", subject: null })).toEqual([]);
    expect(draftProblems({ ...d, body: "Oi, Horizonte. Vamos conversar?" })).toHaveLength(1);
  });
  it("recusa o mesmo texto com o nome trocado: contato em massa não passa", () => {
    const other = { body: ok.replace("Construtora Horizonte", "Vila Nova Incorporadora"), company: "Vila Nova Incorporadora" };
    expect(similarity(d, other)).toBeGreaterThan(0.9);
    expect(draftProblems(d, [other])[0]).toMatch(/quase igual à mensagem para Vila Nova/);
    const own = { company: "Mercado Sol", body: "Bom dia, pessoal do Mercado Sol. A notícia da segunda loja em Hortolândia chamou nossa atenção. Quem cuida da inauguração por aí? Gostaria de mostrar como fazemos a cobertura e a ativação no dia da abertura." };
    expect(draftProblems(d, [own])).toEqual([]);
  });
  it("reconhece a pergunta sobre falar com uma IA sem confundir com outras perguntas", () => {
    for (const t of ["Você é um robô?", "Estou falando com uma pessoa de verdade?", "Isso foi escrito por inteligência artificial?"]) expect(asksIfAi(t), t).toBe(true);
    for (const t of ["Qual o prazo?", "Vocês fazem vídeo com drone?", "Não gosto de robô.", null]) expect(asksIfAi(t)).toBe(false);
  });
});

describe("Destinatário digitado por uma pessoa", () => {
  it("reconhece e-mail, página e telefone, e recusa o resto", () => {
    expect(parseRecipient("Contato@Empresa.com.br")).toEqual({ channel: "email", recipient: "contato@empresa.com.br" });
    expect(parseRecipient("empresa.com.br/contato")).toEqual({ channel: "site", recipient: "https://empresa.com.br/contato" });
    expect(parseRecipient("(19) 3000-0000")).toEqual({ channel: "telefone", recipient: "(19) 3000-0000" });
    expect(parseRecipient("")).toEqual({ channel: "sem_canal", recipient: null });
    expect(() => parseRecipient("javascript:alert(1)")).toThrow();
    expect(() => parseRecipient("fulano")).toThrow();
  });
});
