import type { Permission } from "@/server/auth/permissions";
import type { ZoneKey } from "./hq-layout";

/**
 * A AGÊNCIA COMO SISTEMA — mapa único de departamentos, módulos e salas da sede.
 * O menu, a barra "Sede › Departamento › Módulo", a faixa da sala no topo de cada tela, as páginas de entrada dos
 * departamentos e os pontos clicáveis da sede 3D saem daqui. Uma rota pertence a um só departamento.
 */

export type DeptKey = "recepcao" | "diretoria" | "comercial" | "atendimento" | "marketing" | "criacao" | "estudio" | "eventos" | "financeiro" | "operacoes" | "tecnologia";
export type BusinessLine = "marketing" | "audiovisual" | "eventos" | "midia" | "tecnologia" | "outros";

export type Module = {
  href: string;
  label: string;
  /** Permissão para ver o módulo; null = qualquer pessoa com acesso ao sistema. */
  perm: Permission | null;
  icon: string;
  description: string;
};

export type Department = {
  key: DeptKey;
  /** Sala da sede 3D onde o departamento fica. */
  zone: ZoneKey;
  name: string;
  tagline: string;
  /** Cor do departamento (a mesma da sala). */
  accent: string;
  icon: string;
  /** Linhas de negócio cujos projetos, oportunidades e serviços aparecem na página do departamento. */
  lines?: BusinessLine[];
  modules: Module[];
  /** O que o departamento ainda não tem no sistema (aparece como "a construir", nunca com dado inventado). */
  pending?: string[];
};

export const DEPARTMENTS: Department[] = [
  {
    key: "recepcao", zone: "recepcao", name: "Recepção", accent: "#5B7CFF", icon: "door",
    tagline: "A entrada da sede: daqui você vê a empresa inteira funcionando.",
    modules: [
      { href: "/", label: "Sede", perm: null, icon: "building", description: "A Bluemotion em 3D, com os agentes no estado real." },
      { href: "/?experiencia=1", label: "Conheça a Bluemotion", perm: "company.view", icon: "play", description: "Um voo cinematográfico pela sede, com trilha e as telas reais do sistema." },
      { href: "/notificacoes", label: "Notificações", perm: null, icon: "bell", description: "Avisos do sistema e dos agentes para você." },
    ],
  },
  {
    key: "diretoria", zone: "diretoria", name: "Diretoria", accent: "#5B7CFF", icon: "crown",
    tagline: "Centro de comando: resultados, decisões pendentes e o rumo da empresa.",
    modules: [
      { href: "/diretoria", label: "Painel executivo", perm: "dashboard.view", icon: "gauge", description: "Faturamento, funil, operação e o que pede atenção." },
      { href: "/jarvis", label: "Jarvis", perm: "jarvis.use", icon: "sparkles", description: "O CEO de IA: pergunte, peça e delegue." },
      { href: "/aprovacoes", label: "Aprovações", perm: "approvals.view", icon: "shield", description: "Decisões que esperam por você." },
    ],
  },
  {
    key: "comercial", zone: "comercial", name: "Comercial", accent: "#14B8A6", icon: "handshake",
    tagline: "Prospecção, relacionamento, negociação e vendas.",
    modules: [
      { href: "/comercial/vendas", label: "Vendas do dia", perm: "crm.view", icon: "check", description: "Mensagens para aprovar e enviar, retornos e respostas." },
      { href: "/comercial", label: "Funil", perm: "crm.view", icon: "kanban", description: "Oportunidades por etapa, da prospecção ao fechamento." },
      { href: "/clientes", label: "Clientes", perm: "clients.view", icon: "building", description: "Empresas, contatos e histórico de cada cliente." },
      { href: "/propostas", label: "Propostas", perm: "proposals.view", icon: "file", description: "Propostas, versões, aprovação e PDF." },
      { href: "/comercial/resultados", label: "Resultados e metas", perm: "crm.view", icon: "chart", description: "Atividade, dinheiro recebido e metas do mês." },
      { href: "/comercial/importar", label: "Importar leads", perm: "crm.edit", icon: "upload", description: "Planilha de prospecção direto para o funil." },
      { href: "/propostas/servicos", label: "Serviços e preços", perm: "proposals.view", icon: "tag", description: "Catálogo de serviços usado nas propostas." },
      { href: "/comercial/etapas", label: "Etapas do funil", perm: "crm.configure", icon: "settings", description: "Etapas e probabilidades do funil." },
    ],
  },
  {
    key: "atendimento", zone: "atendimento", name: "Atendimento", accent: "#10B981", icon: "message",
    tagline: "Conversas com clientes e leads, com agentes e equipe juntos.",
    modules: [
      { href: "/whatsapp", label: "WhatsApp", perm: "whatsapp.view", icon: "message", description: "Conversas, passagem para a equipe e retomadas." },
      { href: "/whatsapp/configuracoes", label: "Configurar WhatsApp", perm: "whatsapp.manage", icon: "settings", description: "Número, provedor, webhook e regras do agente." },
    ],
  },
  {
    key: "marketing", zone: "marketing", name: "Marketing", accent: "#EC4899", icon: "megaphone", lines: ["marketing"],
    tagline: "Estratégia, conteúdo, redes sociais e campanhas das marcas.",
    modules: [],
    pending: ["Calendário editorial", "Campanhas e tráfego pago", "Métricas das redes sociais"],
  },
  {
    key: "criacao", zone: "criacao", name: "Criação e design", accent: "#A855F7", icon: "palette", lines: ["marketing"],
    tagline: "Identidade visual, peças e materiais que dão cara às marcas.",
    modules: [],
    pending: ["Demandas criativas e aprovações de peças", "Banco de arquivos e identidades"],
  },
  {
    key: "estudio", zone: "estudio", name: "Estúdio audiovisual", accent: "#8B5CF6", icon: "clapperboard", lines: ["audiovisual"],
    tagline: "Gravações, edição, podcasts e entregas em vídeo.",
    modules: [],
    pending: ["Agenda de gravações", "Edições e entregas", "Banco de conteúdos", "Reserva de equipamentos"],
  },
  {
    key: "eventos", zone: "eventos", name: "Eventos e Mídia LED", accent: "#F97316", icon: "sparkles-stage", lines: ["eventos", "midia"],
    tagline: "Eventos corporativos, ativações, palco, som, luz e painéis de LED.",
    modules: [
      { href: "/midia", label: "Mídia LED", perm: "media.view", icon: "monitor", description: "Telas, reservas, artes e comprovantes de exibição." },
      { href: "/midia/regras", label: "Regras da mídia", perm: "media.manage", icon: "settings", description: "O que a verificação de artes aceita e recusa." },
    ],
    pending: ["Gestão de eventos (cronograma, equipes, fornecedores, logística)", "Equipamentos e reservas"],
  },
  {
    key: "financeiro", zone: "financeiro", name: "Financeiro", accent: "#0EA5E9", icon: "wallet",
    tagline: "Receitas, custos, margens e a saúde financeira da agência.",
    modules: [
      { href: "/historico", label: "Visão financeira", perm: "finance.view", icon: "history", description: "Faturamento, custos e margem por período e linha." },
      { href: "/historico/projetos", label: "Rentabilidade por projeto", perm: "finance.view", icon: "folder", description: "Receita, custo e margem de cada projeto." },
      { href: "/historico/despesas", label: "Despesas", perm: "finance.view", icon: "receipt", description: "Custos lançados e por categoria." },
      { href: "/historico/socios", label: "Sócios", perm: "finance.view_partners", icon: "users", description: "Retiradas e aportes dos sócios." },
      { href: "/historico/conferencia", label: "Conferência", perm: "finance.view", icon: "check", description: "Divergências encontradas na importação." },
      { href: "/historico/importar", label: "Importar planilha", perm: "finance.view", icon: "upload", description: "Planilha financeira histórica para o sistema." },
    ],
    pending: ["Fluxo de caixa e contas a pagar e receber (integração bancária)"],
  },
  {
    key: "operacoes", zone: "operacoes", name: "Operações", accent: "#94A3B8", icon: "folder",
    tagline: "Projetos, prazos, equipe e tarefas de todas as frentes.",
    modules: [
      { href: "/projetos", label: "Projetos", perm: "projects.view", icon: "folder", description: "Todos os projetos, por linha, status e prazo." },
      { href: "/tarefas", label: "Tarefas", perm: "tasks.view", icon: "check", description: "Tarefas da equipe, prazos e responsáveis." },
      { href: "/projetos/importar", label: "Importar projetos", perm: "projects.import", icon: "upload", description: "Planilha de projetos com revisão antes de gravar." },
    ],
  },
  {
    key: "tecnologia", zone: "tecnologia", name: "Tecnologia e IA", accent: "#06B6D4", icon: "cpu",
    tagline: "Agentes de IA, automações, integrações e o próprio sistema.",
    modules: [
      { href: "/empresa", label: "Agentes de IA", perm: "company.view", icon: "network", description: "Organograma, tarefas, fila e desempenho dos agentes." },
      { href: "/empresa/autonomia", label: "Autonomia", perm: "company.view", icon: "sliders", description: "O que cada ferramenta pode fazer sozinha." },
      { href: "/automacoes", label: "Automações", perm: "automations.view", icon: "zap", description: "Rotinas automáticas, execuções e falhas." },
      { href: "/configuracoes/integracoes", label: "Integrações", perm: "integrations.connect", icon: "plug", description: "Microsoft 365 e outras conexões." },
      { href: "/configuracoes/custos-ia", label: "Custos de IA", perm: "jarvis.view_costs", icon: "coins", description: "Gasto com IA por agente, modelo e dia." },
      { href: "/configuracoes/memoria", label: "Memória do Jarvis", perm: "jarvis.use", icon: "brain", description: "O que o Jarvis guarda sobre a empresa." },
      { href: "/configuracoes/sistema", label: "Sistema", perm: "settings.manage", icon: "settings", description: "IA, pausas, pesquisa web e limites." },
      { href: "/configuracoes/usuarios", label: "Pessoas e acessos", perm: "users.manage", icon: "users", description: "Usuários, perfis e permissões." },
      { href: "/configuracoes/perfis", label: "Perfis", perm: "users.manage", icon: "id", description: "Permissões de cada perfil." },
      { href: "/configuracoes/auditoria", label: "Auditoria", perm: "audit.view", icon: "scroll", description: "Registro de tudo o que foi feito, por quem." },
      { href: "/configuracoes", label: "Configurações", perm: "integrations.connect", icon: "settings", description: "Todas as configurações do sistema." },
    ],
  },
];

export const DEPT_BY_KEY = new Map(DEPARTMENTS.map((d) => [d.key, d]));
export const DEPT_BY_ZONE = new Map(DEPARTMENTS.map((d) => [d.zone, d]));

/** Página de entrada de cada departamento (a "sala"). A Recepção entra direto na sede. */
export const deptHome = (key: DeptKey) => (key === "recepcao" ? "/" : `/departamentos/${key}`);

/** Departamento e módulo de uma rota: o módulo de caminho mais específico vence (ex.: /comercial/resultados). */
export function locate(pathname: string): { dept: Department; module: Module | null } {
  if (pathname === "/" || pathname === "/sede") return { dept: DEPT_BY_KEY.get("recepcao")!, module: DEPARTMENTS[0].modules[0] };
  const home = pathname.match(/^\/departamentos\/([a-z]+)/);
  if (home && DEPT_BY_KEY.has(home[1] as DeptKey)) return { dept: DEPT_BY_KEY.get(home[1] as DeptKey)!, module: null };
  let best: { dept: Department; module: Module } | null = null;
  for (const d of DEPARTMENTS) for (const m of d.modules) {
    if (m.href === "/" || m.href.startsWith("/?")) continue;
    if (pathname === m.href || pathname.startsWith(m.href + "/")) if (!best || m.href.length > best.module.href.length) best = { dept: d, module: m };
  }
  return best ?? { dept: DEPT_BY_KEY.get("recepcao")!, module: null };
}

/** Sala da sede onde fica a área de uma rota (para "ver em 3D"). */
export const zoneOfPath = (pathname: string): ZoneKey => locate(pathname).dept.zone;

/**
 * Para onde leva a porta de cada sala da sede. Salas de departamento levam à página do departamento;
 * a sala de reuniões e a convivência levam às telas que elas representam. A recepção é a própria sede.
 */
export const ZONE_DESTINATION: Partial<Record<ZoneKey, { href: string; label: string }>> = {
  ...Object.fromEntries(DEPARTMENTS.filter((d) => d.key !== "recepcao").map((d) => [d.zone, { href: deptHome(d.key), label: d.name }])),
  reunioes: { href: "/propostas", label: "Propostas" },
  convivencia: { href: "/empresa", label: "Mural da equipe" },
};
