/**
 * Estrutura organizacional da Bluemotion Autonomous Company.
 * Departamentos com missão e área do organograma. Os 8 primeiros já existiam (permissões de usuários)
 * e mantêm o mesmo slug; os demais completam a estrutura pedida pelo proprietário.
 * Fonte única: o bootstrap grava/atualiza estes dados no banco a cada implantação.
 */
export type OrgArea = "diretoria" | "receita" | "entrega" | "financas" | "suporte";

export const AREA_LABEL: Record<OrgArea, string> = {
  diretoria: "Diretoria executiva",
  receita: "Receita e clientes",
  entrega: "Produção e entrega",
  financas: "Finanças e controle",
  suporte: "Suporte e dados",
};

export type OrgDepartment = { slug: string; name: string; area: OrgArea; mission: string };

export const ORG_DEPARTMENTS: OrgDepartment[] = [
  { slug: "direcao", name: "Direção", area: "diretoria", mission: "Gestão geral, estratégia, metas, expansão, governança e coordenação de todos os departamentos." },
  { slug: "comercial", name: "Comercial", area: "receita", mission: "Prospecção, qualificação, propostas, negociação, follow-up, fechamento e recuperação de clientes." },
  { slug: "marketing", name: "Marketing", area: "receita", mission: "Branding, planejamento, campanhas, conteúdo, copywriting, design, tráfego pago, SEO e performance." },
  { slug: "audiovisual", name: "Audiovisual", area: "entrega", mission: "Briefings, roteiros, captação, edição, motion design, legendas, versões e entregas." },
  { slug: "eventos", name: "Eventos", area: "entrega", mission: "Planejamento, orçamentos, fornecedores, infraestrutura, montagem, operação, desmontagem e pós-evento." },
  { slug: "midia", name: "Mídia", area: "entrega", mission: "Mídia e publicidade: painéis de LED, mídia indoor, inserções e disponibilidade." },
  { slug: "financeiro", name: "Financeiro", area: "financas", mission: "Contas a pagar e receber, fluxo de caixa, faturamento, cobrança, custos, margens, DRE e planejamento." },
  { slug: "operacoes", name: "Operações", area: "entrega", mission: "Projetos, prazos, distribuição de demandas, capacidade produtiva e gargalos." },
  { slug: "atendimento", name: "Atendimento e sucesso do cliente", area: "receita", mission: "Onboarding, briefings, acompanhamento, satisfação, retenção, renovação e expansão de contratos." },
  { slug: "mercado", name: "Inteligência de mercado", area: "receita", mission: "Concorrentes, tendências, preços, novos mercados e oportunidades." },
  { slug: "expansao", name: "Expansão e novos negócios", area: "receita", mission: "Novos mercados, parcerias, produtos e expansão planejada da empresa." },
  { slug: "qualidade", name: "Qualidade", area: "entrega", mission: "Controle das entregas, validações, padrões e melhoria contínua." },
  { slug: "compras", name: "Compras e suprimentos", area: "entrega", mission: "Cotações, fornecedores, negociações, compras e contratos de aquisição." },
  { slug: "patrimonio", name: "Gestão patrimonial", area: "entrega", mission: "Inventário, equipamentos, ativos, manutenção, localização, disponibilidade e depreciação." },
  { slug: "controladoria", name: "Controladoria e auditoria", area: "financas", mission: "Auditoria de processos, despesas, números, resultados e controles internos." },
  { slug: "juridico", name: "Jurídico e compliance", area: "financas", mission: "Contratos, obrigações, LGPD, direitos autorais, conformidade e riscos jurídicos." },
  { slug: "riscos", name: "Riscos e continuidade", area: "financas", mission: "Prevenção, contingência, recuperação e continuidade operacional." },
  { slug: "tecnologia", name: "Tecnologia e inovação", area: "suporte", mission: "Infraestrutura, integrações, segurança, saúde dos agentes, custos de IA e evolução tecnológica." },
  { slug: "bi", name: "Business Intelligence", area: "suporte", mission: "Dados, indicadores, análises e previsões a partir do banco da empresa." },
  { slug: "conhecimento", name: "Gestão de conhecimento", area: "suporte", mission: "Memória corporativa, documentação, padronização de processos e treinamento." },
  { slug: "rh", name: "Recursos humanos", area: "suporte", mission: "Colaboradores, prestadores, agentes, desempenho, capacitação e custos de pessoal." },
  { slug: "pd", name: "Pesquisa e desenvolvimento", area: "suporte", mission: "Novos produtos, serviços, tecnologias e modelos de negócio." },
];

export const DEFAULT_DEPARTMENTS = ORG_DEPARTMENTS.map((d) => ({ slug: d.slug, name: d.name }));
