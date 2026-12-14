import { and, gte, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { aiUsage } from "../db/schema";
import { logger } from "../logger";
import type { Actor } from "../auth/rbac";
import { AnthropicProvider } from "./providers/anthropic";
import { OpenAIProvider } from "./providers/openai";
import { ProviderError, type ChatRequest, type ChatResponse, type LLMProvider } from "./providers/types";
import { costUsdMicros } from "./pricing";
import { AppError } from "../errors";

export type AiTask = "orchestrate" | "analysis" | "fast";

/**
 * reason distingue indisponibilidade de configuração (sem chave, limite atingido, pausa) — que não é culpa
 * de quem chamou e não deve contar como falha de um agente — de falha do provedor depois das novas tentativas.
 */
export class AiUnavailableError extends AppError {
  constructor(m: string, public reason: "not_configured" | "budget" | "paused" | "provider_error" = "provider_error") { super(m, "ai_unavailable", 503); }
}

let override: { provider: LLMProvider; model?: string } | null = null;
/** Usado em testes automatizados para injetar um provedor roteirizado. */
export function setProviderOverride(p: { provider: LLMProvider; model?: string } | null) { override = p; }

function providerByName(name: string | undefined): LLMProvider | null {
  if (name === "anthropic" && process.env.ANTHROPIC_API_KEY) return new AnthropicProvider(process.env.ANTHROPIC_API_KEY, process.env.ANTHROPIC_BASE_URL || undefined);
  if (name === "openai" && process.env.OPENAI_API_KEY) return new OpenAIProvider(process.env.OPENAI_API_KEY);
  return null;
}

function modelFor(provider: string, task: AiTask): string | null {
  if (provider === "anthropic") {
    return task === "analysis" ? process.env.AI_MODEL_ANALYSIS || "claude-opus-5-5"
      : task === "fast" ? process.env.AI_MODEL_FAST || "claude-haiku-5-5"
      : process.env.AI_MODEL_ORCHESTRATOR || "claude-sonnet-5-5";
  }
  if (provider === "openai") return process.env.AI_MODEL_OPENAI_ORCHESTRATOR || null;
  return null;
}

/** Diz se há algum provedor configurado (usado pela interface para mostrar o estado do Jarvis). */
export function aiStatus() {
  if (override) return { available: true, provider: override.provider.name, reason: null as string | null };
  const primary = process.env.AI_PRIMARY_PROVIDER || "anthropic";
  const p = providerByName(primary);
  if (p) return { available: true, provider: p.name, reason: null };
  return { available: false, provider: null, reason: primary === "openai" ? "OPENAI_API_KEY não configurada" : "ANTHROPIC_API_KEY não configurada" };
}

/** Início do mês corrente no fuso de São Paulo (o servidor costuma rodar em UTC). Brasil sem horário de verão desde 2019. */
export function monthStartSaoPaulo(now = new Date()): Date {
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(now);
  return new Date(`${ym}-01T00:00:00-03:00`);
}

export async function monthSpendUsd(): Promise<number> {
  const start = monthStartSaoPaulo();
  const [r] = await getDb().select({ micros: sql<number>`coalesce(sum(${aiUsage.costUsdMicros}),0)::bigint` }).from(aiUsage).where(and(gte(aiUsage.createdAt, start)));
  return Number(r.micros) / 1_000_000;
}

type CallOpts = { task: AiTask; actor: Actor; agentKey: string; conversationId?: string | null; agentTaskId?: string | null; request: Omit<ChatRequest, "model">; signal?: AbortSignal };

/**
 * Ponto único de chamada aos modelos: escolhe provedor e modelo por tarefa, aplica limite de orçamento,
 * tenta novamente em falhas temporárias, usa o provedor reserva e registra uso e custo.
 */
export async function callModel(opts: CallOpts): Promise<ChatResponse> {
  const budget = Number(process.env.AI_MONTHLY_BUDGET_USD ?? 150);
  if (budget > 0 && (await monthSpendUsd()) >= budget) {
    throw new AiUnavailableError(`Limite mensal de IA atingido (US$ ${budget}). Um administrador pode ajustar AI_MONTHLY_BUDGET_USD.`, "budget");
  }
  const chain: { provider: LLMProvider; model: string }[] = [];
  if (override) chain.push({ provider: override.provider, model: override.model ?? "roteirizado" });
  else {
    for (const name of [process.env.AI_PRIMARY_PROVIDER || "anthropic", process.env.AI_FALLBACK_PROVIDER]) {
      const p = providerByName(name || undefined);
      const m = p ? modelFor(p.name, opts.task) : null;
      if (p && m && !chain.some((c) => c.provider.name === p.name)) chain.push({ provider: p, model: m });
    }
  }
  if (!chain.length) throw new AiUnavailableError("O Jarvis ainda não tem um provedor de IA configurado. Defina ANTHROPIC_API_KEY (ou OPENAI_API_KEY) no servidor.", "not_configured");

  let lastErr: unknown;
  for (const { provider, model } of chain) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const started = Date.now();
      try {
        const res = await provider.chat({ ...opts.request, model }, opts.signal);
        await record(opts, provider.name, res.model, res.usage, Date.now() - started, true, null);
        return res;
      } catch (e) {
        lastErr = e;
        const retryable = e instanceof ProviderError && e.retryable;
        await record(opts, provider.name, model, { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }, Date.now() - started, false, (e as Error).message);
        logger.warn({ provider: provider.name, model, attempt, err: (e as Error).message }, "falha na chamada ao modelo");
        if (!retryable) break;
        if (attempt === 1) await new Promise((r) => setTimeout(r, 800));
      }
    }
  }
  throw new AiUnavailableError(`Não foi possível falar com o provedor de IA: ${(lastErr as Error)?.message ?? "erro desconhecido"}`);
}

async function record(opts: CallOpts, provider: string, model: string, usage: ChatResponse["usage"], latencyMs: number, ok: boolean, error: string | null) {
  try {
    await getDb().insert(aiUsage).values({
      userId: opts.actor.userId, departmentId: opts.actor.departmentId, conversationId: opts.conversationId ?? null, agentKey: opts.agentKey,
      provider, model, task: opts.task, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
      cacheReadTokens: usage.cacheReadTokens, cacheWriteTokens: usage.cacheWriteTokens,
      costUsdMicros: ok ? costUsdMicros(model, usage) : 0, latencyMs, ok, error, agentTaskId: opts.agentTaskId ?? null,
    });
  } catch (e) {
    logger.error({ err: (e as Error).message }, "não foi possível registrar uso de IA");
  }
}
