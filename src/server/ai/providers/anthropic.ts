import { ProviderError, type Block, type ChatRequest, type ChatResponse, type LLMProvider } from "./types";

/** Adaptador para a Messages API da Anthropic (Claude), com cache de prompt no system e nas ferramentas. */
export class AnthropicProvider implements LLMProvider {
  readonly name = "anthropic";
  constructor(private apiKey: string, private baseUrl = "https://api.anthropic.com", private fetchImpl: typeof fetch = fetch) {}

  buildBody(req: ChatRequest) {
    const custom = (req.tools ?? []).map((t, i, arr) => ({
      name: t.name, description: t.description, input_schema: t.inputSchema,
      ...(i === arr.length - 1 ? { cache_control: { type: "ephemeral" } } : {}),
    }));
    // Ferramenta de servidor da Anthropic: as buscas rodam no provedor e voltam na mesma resposta.
    const server = req.webSearch ? [{ type: "web_search_20250305", name: "web_search", max_uses: req.webSearch.maxUses, user_location: { type: "approximate", city: "Sumaré", region: "São Paulo", country: "BR", timezone: "America/Sao_Paulo" } }] : [];
    const tools = [...server, ...custom];
    return {
      model: req.model,
      max_tokens: req.maxTokens ?? 4096,
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages: req.messages.map((m) => ({
        role: m.role,
        content: m.content.map((b) => {
          if (b.type === "text") return { type: "text", text: b.text };
          if (b.type === "tool_use") return { type: "tool_use", id: b.id, name: b.name, input: b.input };
          if (b.type === "image") return { type: "image", source: { type: "base64", media_type: b.mediaType, data: b.data } };
          return { type: "tool_result", tool_use_id: b.toolUseId, content: b.content, ...(b.isError ? { is_error: true } : {}) };
        }),
      })),
      ...(tools.length ? { tools } : {}),
    };
  }

  async chat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    try {
      return await this.send(req, signal);
    } catch (e) {
      // Pesquisa web não habilitada na organização (Console da Anthropic): refaz a chamada sem ela e avisa.
      if (req.webSearch && e instanceof ProviderError && e.status === 400 && /web[ _]search/i.test(e.message)) {
        const res = await this.send({ ...req, webSearch: undefined }, signal);
        return { ...res, notices: [...(res.notices ?? []), `Pesquisa web indisponível no provedor: ${e.message}`] };
      }
      throw e;
    }
  }

  private async send(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}/v1/messages`, {
        method: "POST", signal,
        headers: { "content-type": "application/json", "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(this.buildBody(req)),
      });
    } catch (e) {
      throw new ProviderError(`Falha de rede com a Anthropic: ${(e as Error).message}`, this.name, null, true);
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok) {
      const msg = json?.error?.message ?? res.statusText;
      throw new ProviderError(`Anthropic ${res.status}: ${msg}`, this.name, res.status, res.status === 429 || res.status >= 500);
    }
    const content: Block[] = (json.content ?? []).flatMap((b: any): Block[] => {
      if (b.type === "text") {
        // Trechos vindos da pesquisa web trazem citações: a fonte fica junto do texto, para conferência.
        const urls = [...new Set<string>((b.citations ?? []).map((c: any) => c?.url).filter((u: unknown): u is string => typeof u === "string"))];
        return [{ type: "text", text: urls.length ? `${b.text} [fonte: ${urls.join(" ; ")}]` : b.text }];
      }
      if (b.type === "tool_use") return [{ type: "tool_use", id: b.id, name: b.name, input: b.input ?? {} }];
      return [];
    });
    const sr = json.stop_reason;
    return {
      provider: this.name, model: json.model ?? req.model, content,
      stopReason: sr === "tool_use" ? "tool_use" : sr === "end_turn" || sr === "stop_sequence" ? "end_turn" : sr === "max_tokens" ? "max_tokens" : "other",
      usage: {
        inputTokens: json.usage?.input_tokens ?? 0, outputTokens: json.usage?.output_tokens ?? 0,
        cacheReadTokens: json.usage?.cache_read_input_tokens ?? 0, cacheWriteTokens: json.usage?.cache_creation_input_tokens ?? 0,
        webSearchRequests: json.usage?.server_tool_use?.web_search_requests ?? 0,
      },
    };
  }
}
