/** Formato de mensagens independente de provedor. Trocar de modelo não exige reescrever o Jarvis. */
export type TextBlock = { type: "text"; text: string };
export type ToolUseBlock = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export type ToolResultBlock = { type: "tool_result"; toolUseId: string; content: string; isError?: boolean };
/** Imagem enviada ao modelo (base64). Usada na verificação automática das artes de anúncio. */
export type ImageBlock = { type: "image"; mediaType: "image/png" | "image/jpeg" | "image/webp"; data: string };
export type Block = TextBlock | ToolUseBlock | ToolResultBlock | ImageBlock;
export type Msg = { role: "user" | "assistant"; content: Block[] };
export type ToolSpec = { name: string; description: string; inputSchema: Record<string, unknown> };

export type ChatRequest = {
  model: string;
  system: string;
  messages: Msg[];
  tools?: ToolSpec[];
  maxTokens?: number;
  temperature?: number;
  /**
   * Pesquisa na web feita pelo próprio provedor (ferramenta de servidor). Só é enviada quando a direção
   * liga a opção e só para os agentes que dependem dela; maxUses limita as buscas por chamada.
   */
  webSearch?: { maxUses: number };
};

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; webSearchRequests?: number };

export type ChatResponse = {
  provider: string;
  model: string;
  content: Block[];
  stopReason: "end_turn" | "tool_use" | "max_tokens" | "other";
  usage: Usage;
  /** Avisos do provedor que não impedem a resposta (ex.: pesquisa web recusada e chamada refeita sem ela). */
  notices?: string[];
};

export interface LLMProvider {
  readonly name: string;
  chat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse>;
}

export class ProviderError extends Error {
  constructor(message: string, public provider: string, public status: number | null, public retryable: boolean) { super(message); }
}

export const textOf = (blocks: Block[]) => blocks.filter((b): b is TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
