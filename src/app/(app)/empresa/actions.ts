"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { formToObject, runAction, type ActionState } from "@/server/web/action";
import { requireId } from "@/server/modules/companies";
import { assignTask, cancelAgentTask, requeueAgentTask, setAgentConfig, setToolAutonomy } from "@/server/agents/tasks";
import { dispatchAgents } from "@/server/agents/runtime";
import { assertCan } from "@/server/auth/rbac";
import { ValidationError } from "@/server/errors";

export async function assignTaskAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    const f = formToObject(fd) as Record<string, string>;
    const { task, agent } = await getDb().transaction((tx) => assignTask(tx, actor, {
      agentKey: f.agentKey || undefined, title: f.title, instructions: f.instructions,
      priority: (f.priority || "medium") as "medium", dueDate: f.dueDate || null,
    }));
    revalidatePath("/empresa", "layout");
    return { ok: true, message: `Tarefa #${task.number} na fila de ${agent.name}.`, data: { id: task.id } };
  });
}

export async function cancelAgentTaskAction(id: string): Promise<ActionState> {
  return runAction(async (actor) => {
    const r = await getDb().transaction((tx) => cancelAgentTask(tx, actor, requireId(id, "tarefa")));
    revalidatePath("/empresa", "layout");
    return { ok: true, message: `${r.canceladas} tarefa(s) cancelada(s).` };
  });
}

export async function requeueAgentTaskAction(id: string): Promise<ActionState> {
  return runAction(async (actor) => {
    await getDb().transaction((tx) => requeueAgentTask(tx, actor, requireId(id, "tarefa")));
    revalidatePath("/empresa", "layout");
    return { ok: true, message: "Tarefa devolvida à fila." };
  });
}

export async function setAgentConfigAction(key: string, patch: { autonomyCeiling?: number; enabled?: boolean }): Promise<ActionState> {
  return runAction(async (actor) => {
    await getDb().transaction((tx) => setAgentConfig(tx, actor, key, patch));
    revalidatePath("/empresa", "layout");
    return { ok: true, message: "Salvo." };
  });
}

export async function setToolLevelAction(tool: string, level: string): Promise<ActionState> {
  return runAction(async (actor) => {
    const v = level === "" ? null : Number(level);
    if (v !== null && ![1, 2, 3, 4].includes(v)) throw new ValidationError("Nível inválido");
    await getDb().transaction((tx) => setToolAutonomy(tx, actor, tool, v as 1 | null));
    revalidatePath("/empresa/autonomia");
    return { ok: true, message: "Matriz atualizada." };
  });
}

/** Processa a próxima tarefa agora, sem esperar o worker (útil em homologação). */
export async function runQueueNowAction(): Promise<ActionState> {
  return runAction(async (actor) => {
    assertCan(actor, "company.manage");
    const r = await dispatchAgents({ workerId: `web-${actor.userId}`, maxTasks: 1 });
    revalidatePath("/empresa", "layout");
    if (r.skipped) return { ok: false, message: `Fila não processada: ${r.skipped}.` };
    if (!r.ran.length) return { ok: true, message: "Nenhuma tarefa pronta na fila." };
    return { ok: true, message: `Tarefa executada: ${r.ran.map((x) => x.status).join(", ")}.` };
  });
}
