import "dotenv/config";
import { PgBoss } from "pg-boss";
import { getDb, closeDb } from "../server/db/client";
import { automations } from "../server/db/schema";
import { runAutomation } from "../server/automations/runner";
import { purgeExpiredSessions } from "../server/auth/session";
import { dispatchAgents } from "../server/agents/runtime";
import { logger } from "../server/logger";

/**
 * Worker de automações. Fila e agendamentos ficam no próprio PostgreSQL (pg-boss) — sem Redis, sem custo extra.
 * Cada automação vira uma fila com agendamento cron no fuso de São Paulo, retentativas e histórico.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada");
  const tz = process.env.AUTOMATIONS_TIMEZONE || "America/Sao_Paulo";
  const boss = new PgBoss({ connectionString: url, schema: "pgboss" });
  boss.on("error", (e) => logger.error({ err: e }, "erro na fila"));
  await boss.start();

  const db = getDb();
  // As automações vêm do banco. O worker pode subir antes do web terminar o bootstrap de uma versão nova
  // (que cadastra automações novas), então a lista é conferida de novo a cada 5 minutos: automações novas
  // ganham fila e agendamento, e mudanças de horário ou de liga/desliga feitas na tela passam a valer.
  const registered = new Set<string>();
  const lastState = new Map<string, string>();
  const syncAutomations = async () => {
    const list = await db.select().from(automations);
    for (const a of list) {
      const queue = `automation.${a.key}`;
      const state = `${a.scheduleCron ?? ""}|${a.enabled}`;
      if (!registered.has(a.key)) {
        await boss.createQueue(queue, { retryLimit: 2, retryDelay: 60, retryBackoff: true }).catch(() => undefined);
        await boss.work<{ key: string }>(queue, async (jobs) => {
          for (const job of jobs) {
            const r = await runAutomation(job.data.key, "schedule");
            logger.info({ key: job.data.key, status: r.status }, "automação executada");
          }
        });
        registered.add(a.key);
      }
      if (lastState.get(a.key) !== state) {
        if (a.scheduleCron && a.enabled) await boss.schedule(queue, a.scheduleCron, { key: a.key }, { tz });
        else await boss.unschedule(queue).catch(() => undefined);
        lastState.set(a.key, state);
        logger.info({ key: a.key, cron: a.scheduleCron, enabled: a.enabled }, "automação registrada");
      }
    }
  };
  await syncAutomations();
  await boss.createQueue("automations.sync", { retryLimit: 0 }).catch(() => undefined);
  await boss.schedule("automations.sync", "*/5 * * * *", {}, { tz });
  await boss.work("automations.sync", async () => { await syncAutomations(); });

  await boss.createQueue("maintenance.sessions").catch(() => undefined);
  await boss.schedule("maintenance.sessions", "17 3 * * *", {}, { tz });
  await boss.work("maintenance.sessions", async () => { await purgeExpiredSessions(db); });

  // Agentes autônomos: a cada minuto o worker executa as tarefas prontas da fila (até 3 por passagem).
  // Sem chave de IA, ou com os interruptores desligados, as tarefas ficam na fila sem gastar tentativas.
  await boss.createQueue("agents.dispatch", { retryLimit: 0 }).catch(() => undefined);
  await boss.schedule("agents.dispatch", "* * * * *", {}, { tz });
  await boss.work("agents.dispatch", async () => {
    const r = await dispatchAgents({ workerId: `worker-${process.pid}`, maxTasks: Number(process.env.AGENTS_MAX_TASKS_PER_MINUTE ?? 3) });
    if (r.ran.length || r.recovered) logger.info({ ran: r.ran, recovered: r.recovered }, "agentes: tarefas executadas");
  });

  logger.info("Worker do BLUEMOTION OS em execução");
  const shutdown = async () => { logger.info("Encerrando worker…"); await boss.stop({ graceful: true, timeout: 20_000 }); await closeDb(); process.exit(0); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((e) => { logger.fatal({ err: e }, "worker falhou ao iniciar"); process.exit(1); });

