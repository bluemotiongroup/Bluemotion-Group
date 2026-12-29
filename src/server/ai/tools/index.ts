import { registerTools, executeTool, allTools } from "./registry";
import { coreTools } from "./core";
import { microsoftTools } from "./microsoft";
import { orgTools } from "./org";
import { salesTools } from "./sales";
import { registerApprovalExecutor } from "../../modules/approvals-decide";
import { actorForUser, asAgent, type Actor } from "../../auth/rbac";
import { AppError } from "../../errors";
import { onTaskApprovalDecided } from "../../agents/tasks";
import type { Tx } from "../../db/client";

let ready = false;

type ApprovedPayload = { toolName: string; input: unknown; conversationId: string | null; requestedByUserId: string; agentKey: string; agentTaskId?: string | null };

/** Registra as ferramentas e os executores de aprovação das ações sensíveis (idempotente). */
export function ensureToolsRegistered() {
  if (ready) return;
  registerTools([...coreTools, ...microsoftTools, ...orgTools, ...salesTools] as never);
  // Ação sensível aprovada: executa em nome de QUEM SOLICITOU (com as permissões dele), registrando quem aprovou.
  // Se a ação veio de uma tarefa autônoma de agente, a tarefa é atualizada na mesma transação.
  const runApproved = async (tx: Tx, decider: Actor, a: { id: string; payload: unknown }, approved: boolean, note: string | null) => {
    const p = a.payload as ApprovedPayload;
    let data: unknown = { executado: false };
    if (approved) {
      const requester = asAgent(await actorForUser(tx, p.requestedByUserId), p.agentKey ?? "jarvis");
      const r = await executeTool({ actor: requester, toolName: p.toolName, rawInput: p.input, conversationId: p.conversationId, approved: true, callId: `aprovacao-${a.id}`, agentTaskId: p.agentTaskId ?? null });
      if (!r.ok) throw new AppError(`A ação aprovada falhou ao executar: ${r.error}`, "execution_failed", 502);
      data = r.data;
    }
    if (p.agentTaskId) await onTaskApprovalDecided(tx, p.agentTaskId, a.id, approved, decider.name, note);
    return data;
  };
  for (const t of ["agent.sensitive_action", "email.send", "calendar.create_external"]) registerApprovalExecutor(t, runApproved as never);
  ready = true;
}

export { allTools };
