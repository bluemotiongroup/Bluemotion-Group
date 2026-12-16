/**
 * Catálogo de permissões e perfis padrão.
 * Formato: <recurso>.<ação>. O administrador pode ajustar perfis, permissões
 * por departamento e exceções individuais (concessão ou negação) na interface.
 * Regra de precedência: negação individual > concessão individual > departamento > perfil.
 */
export const PERMISSIONS = {
  "dashboard.view": "Ver visão geral",
  "dashboard.view_financial": "Ver indicadores financeiros e estratégicos no painel",
  "clients.view": "Ver clientes e contatos",
  "clients.create": "Cadastrar clientes e contatos",
  "clients.edit": "Editar clientes e contatos",
  "clients.delete": "Excluir clientes e contatos",
  "crm.view": "Ver funil comercial (próprias oportunidades)",
  "crm.view_all": "Ver oportunidades de toda a equipe",
  "crm.edit": "Criar e mover oportunidades, registrar atividades",
  "crm.delete": "Excluir oportunidades",
  "crm.configure": "Personalizar etapas do funil",
  "proposals.view": "Ver propostas",
  "proposals.edit": "Criar e editar propostas",
  "proposals.view_costs": "Ver custos e margens das propostas",
  "proposals.approve": "Aprovar propostas internamente",
  "proposals.send": "Registrar envio e decisão do cliente",
  "services.manage": "Gerenciar catálogo de serviços",
  "projects.view": "Ver projetos",
  "projects.edit": "Criar e editar projetos",
  "projects.delete": "Excluir projetos",
  "projects.view_financial": "Ver valores contratados dos projetos",
  "projects.import": "Importar projetos de planilhas (CSV/Excel)",
  "tasks.view": "Ver tarefas (próprias e dos projetos que participa)",
  "tasks.view_all": "Ver tarefas de toda a equipe",
  "tasks.edit": "Criar e editar tarefas",
  "approvals.view": "Ver aprovações",
  "approvals.decide": "Aprovar ou rejeitar ações",
  "finance.view": "Ver informações financeiras",
  "finance.edit": "Alterar informações financeiras",
  "finance.view_partners": "Ver valores e distribuições dos sócios (Agnaldo e Cristiano)",
  "jarvis.use": "Usar o Jarvis",
  "company.view": "Ver a empresa: departamentos, agentes, tarefas de agentes e sede digital 3D",
  "company.assign": "Atribuir tarefas aos agentes e departamentos",
  "company.manage": "Pausar agentes, alterar tetos de autonomia e a matriz de autonomia",
  "media.view": "Ver a mídia LED: telas, ocupação, reservas e receita",
  "media.manage": "Cadastrar telas, preços e regras da venda automática de anúncios",
  "whatsapp.view": "Ver as conversas do WhatsApp atendidas pelos agentes",
  "whatsapp.reply": "Assumir conversas do WhatsApp e responder pelo sistema",
  "whatsapp.manage": "Configurar o atendimento por WhatsApp: conhecimento, teto de gasto e retomada de conversas",
  "jarvis.authorize_agents": "Autorizar ações preparadas por agentes de IA",
  "jarvis.view_costs": "Ver custos de IA",
  "memory.manage": "Gerenciar memória da empresa",
  "automations.view": "Ver automações",
  "automations.manage": "Ativar, desativar e executar automações",
  "integrations.connect": "Conectar a própria conta Microsoft 365",
  "integrations.manage": "Gerenciar integrações da empresa",
  "email.send": "Enviar e-mails externos pelo sistema",
  "audit.view": "Ver registro de auditoria",
  "users.manage": "Gerenciar usuários, perfis e permissões",
  "settings.manage": "Alterar configurações do sistema",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

const base: Permission[] = ["dashboard.view", "tasks.view", "tasks.edit", "jarvis.use", "integrations.connect", "approvals.view"];
const commercialCore: Permission[] = [
  "clients.view", "clients.create", "clients.edit", "crm.view", "crm.edit",
  "proposals.view", "proposals.edit", "proposals.send", "projects.view",
];

export const DEFAULT_ROLES: Record<string, { name: string; description: string; permissions: Permission[] }> = {
  admin: { name: "Administrador", description: "Acesso total, inclusive usuários e configurações", permissions: ALL_PERMISSIONS },
  direcao: {
    name: "Sócio/Direção", description: "Visão completa do negócio, aprovações e estratégia",
    permissions: ALL_PERMISSIONS.filter((p) => p !== "users.manage" && p !== "settings.manage"),
  },
  comercial: {
    name: "Comercial", description: "CRM, clientes e propostas",
    permissions: [...base, ...commercialCore, "proposals.view_costs", "projects.edit", "services.manage", "company.view", "company.assign", "whatsapp.view", "whatsapp.reply"],
  },
  marketing: {
    name: "Marketing", description: "Projetos de marketing, clientes e tarefas",
    permissions: [...base, "clients.view", "crm.view", "proposals.view", "projects.view", "projects.edit"],
  },
  audiovisual: {
    name: "Audiovisual", description: "Produções, projetos e tarefas",
    permissions: [...base, "clients.view", "projects.view", "projects.edit"],
  },
  eventos: {
    name: "Eventos", description: "Eventos, projetos e tarefas",
    permissions: [...base, "clients.view", "proposals.view", "projects.view", "projects.edit"],
  },
  financeiro: {
    name: "Financeiro", description: "Informações financeiras, custos e margens",
    permissions: [...base, "clients.view", "crm.view", "crm.view_all", "proposals.view", "proposals.view_costs",
      "projects.view", "projects.view_financial", "finance.view", "finance.edit", "dashboard.view_financial", "audit.view"],
  },
  operacoes: {
    name: "Operações", description: "Projetos, tarefas e distribuição de demandas",
    permissions: [...base, "clients.view", "projects.view", "projects.edit", "projects.import", "tasks.view_all", "automations.view", "company.view", "company.assign"],
  },
  colaborador: {
    name: "Colaborador", description: "Tarefas próprias e projetos em que participa",
    permissions: [...base, "projects.view"],
  },
  externo: {
    name: "Prestador externo", description: "Somente tarefas atribuídas a ele",
    permissions: ["tasks.view", "tasks.edit"],
  },
};

/** Departamentos da empresa (os 8 originais + os da estrutura da empresa autônoma). Missão e área em server/agents/org.ts. */
export { DEFAULT_DEPARTMENTS } from "../agents/org";

/**
 * Permissões criadas depois da instalação inicial e concedidas uma única vez a perfis existentes.
 * O bootstrap registra a concessão; se o administrador remover depois, ela não volta.
 */
export const PERMISSION_GRANTS: { id: string; roles: string[]; permissions: Permission[] }[] = [
  { id: "0.6.0-empresa", roles: ["direcao"], permissions: ["company.view", "company.assign", "company.manage"] },
  { id: "0.6.0-empresa-gestores", roles: ["comercial", "operacoes"], permissions: ["company.view", "company.assign"] },
  { id: "0.8.0-midia", roles: ["direcao"], permissions: ["media.view", "media.manage"] },
  { id: "0.8.0-midia-leitura", roles: ["comercial", "financeiro"], permissions: ["media.view"] },
  { id: "0.9.0-whatsapp", roles: ["direcao"], permissions: ["whatsapp.view", "whatsapp.reply", "whatsapp.manage"] },
  { id: "0.9.0-whatsapp-comercial", roles: ["comercial"], permissions: ["whatsapp.view", "whatsapp.reply"] },
];
