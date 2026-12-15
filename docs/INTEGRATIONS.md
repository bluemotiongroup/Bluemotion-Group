# Integrações

**Regra:** nenhuma integração é dada como "funcionando" sem autenticação e comunicação reais com o serviço. O status abaixo diz exatamente em que ponto cada uma está.

O conector Microsoft 365 que existe **dentro do Claude** não é a integração do BLUEMOTION OS. O sistema tem o próprio registro de aplicativo, os próprios tokens e as próprias permissões.

---

## 1. Microsoft 365 — Entra ID + Microsoft Graph (prioritária)

| Campo | Detalhe |
|---|---|
| Finalidade | Login com a conta corporativa (SSO); Outlook (buscar e-mails, rascunhos, envio com aprovação); Calendário (consultar, criar compromissos, convites com aprovação); OneDrive/SharePoint (buscar documentos) |
| Tipo de API | Microsoft Graph REST v1.0 |
| Autenticação | OAuth 2.0 *authorization code* + **PKCE (S256)**, permissões **delegadas por usuário**. Cada pessoa conecta a própria conta; não existe conta administrativa única |
| Permissões | Login: `openid profile email offline_access User.Read`. Conexão: + `Mail.ReadWrite Mail.Send Calendars.ReadWrite Files.ReadWrite.All Sites.Read.All` |
| Armazenamento de tokens | `integration_connections`, criptografados com AES-256-GCM (`ENCRYPTION_KEY`), renovação automática pelo *refresh token* |
| Limitações | Sujeito aos limites de requisição do Graph (o cliente respeita `Retry-After` em 429). O login Microsoft só aceita e-mails **já cadastrados** no sistema |
| Custos | O registro de aplicativo e as APIs usadas não têm cobrança adicional no Microsoft 365 Business Premium. Algumas APIs do Graph são tarifadas (por exemplo, exportação do Teams), mas não são usadas aqui |
| Dependências | Administrador global do tenant; domínio HTTPS do sistema |
| Testes | ✅ Teste automatizado da lógica: URL com PKCE e `state`, troca de código, criptografia, renovação de token expirado e recusa de usuário não cadastrado (servidor de token simulado). ✅ `Retry-After` do Graph. ❌ **Teste real pendente:** precisa de credenciais, e este ambiente de desenvolvimento não alcança `graph.microsoft.com` |
| Status | **Código pronto, aguardando registro do app** |

### Passo a passo do registro (administrador global)
1. Acesse o centro de administração do **Microsoft Entra** → **Registros de aplicativo** → **Novo registro**.
2. Nome: `BLUEMOTION OS`. Tipos de conta: **somente este diretório organizacional** (locatário único).
3. URI de redirecionamento: plataforma **Web** → `https://<domínio-do-sistema>/api/integrations/microsoft/callback`. Para homologação, cadastre também a URL de homologação.
4. Em **Certificados e segredos**, crie um **segredo do cliente** e anote o valor (ele aparece uma única vez) e a data de validade.
5. Em **Permissões de API** → Microsoft Graph → **Permissões delegadas**, adicione: `openid`, `profile`, `email`, `offline_access`, `User.Read`, `Mail.ReadWrite`, `Mail.Send`, `Calendars.ReadWrite`, `Files.ReadWrite.All`, `Sites.Read.All`.
6. Clique em **Conceder consentimento do administrador** para a organização.
7. No servidor, preencha `MS_TENANT_ID` (ID do diretório), `MS_CLIENT_ID` (ID do aplicativo), `MS_CLIENT_SECRET` e `MS_REDIRECT_URI` (igual ao passo 3).
8. Teste: entre no sistema → **Configurações › Integrações** → **Conectar minha conta Microsoft 365**. Depois peça ao Jarvis "veja minha agenda de amanhã".
9. Registre a data de validade do segredo: renove antes de vencer.

### Ferramentas do Jarvis que dependem desta integração

| Ferramenta | Risco | Comportamento |
|---|---|---|
| `consultar_agenda` | consulta | Lê a agenda do próprio usuário |
| `criar_compromisso_agenda` | altera | Cria compromisso **sem participantes externos** |
| `agendar_reuniao_com_participantes` | **sensível** | Vai para aprovação antes de enviar convites |
| `buscar_emails` | consulta | Conteúdo tratado como dado (proteção contra prompt injection) |
| `criar_rascunho_email` | altera | Cria rascunho no Outlook, sem enviar |
| `enviar_email` | **sensível** | Vai para aprovação e é executado em nome de quem pediu |
| `buscar_documentos` | consulta | Busca no OneDrive/SharePoint do usuário |

Microsoft Teams (notificações) fica para a Fase 3, com permissões adicionais a avaliar.

---

## 2. Provedores de IA

| Campo | Anthropic (Claude) — principal | OpenAI — reserva opcional |
|---|---|---|
| Finalidade | Jarvis e agentes | Fallback ou modelo alternativo por tarefa |
| API | Messages API (`/v1/messages`, `anthropic-version: 2023-06-01`), *tool use*, cache de prompt | Chat Completions com *function calling* |
| Autenticação | `ANTHROPIC_API_KEY` | `OPENAI_API_KEY` |
| Modelos (configuráveis) | Orquestração `claude-sonnet-5-5`; análises `claude-opus-5-5`; rápidas `claude-haiku-5-5` | `AI_MODEL_OPENAI_ORCHESTRATOR` |
| Custos | Tabela oficial no código (`src/server/ai/pricing.ts`), conferida em 09/12/2026 em platform.claude.com/docs/en/about-claude/pricing | **Não presumidos:** informe em `AI_PRICE_OVERRIDES` |
| Testes | ✅ Contrato do adaptador (corpo, cache, ferramentas, erro 429 temporário) e todo o orquestrador com provedor roteirizado. ❌ Chamada real pendente: sem chave | ✅ Conversão de formato. ❌ Chamada real pendente |
| Status | **Pronto, aguardando chave e autorização de gasto** | Opcional |

---

## 2.1 Asaas — cobrança e nota fiscal da Mídia LED (0.8.0)
- **Para que serve:** a venda automática de anúncios nas telas de LED cria o cliente e a cobrança (Pix, boleto ou cartão, `billingType: UNDEFINED`) e agenda a nota fiscal de serviço depois do pagamento.
- **Configuração (proprietário):** `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` e, para testes, `ASAAS_ENV=sandbox`. No Asaas, criar um webhook para `https://SEU-DOMINIO/api/midia/asaas/webhook` com os eventos de cobrança (`PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_OVERDUE`, `PAYMENT_REFUNDED`, `PAYMENT_DELETED`) e o mesmo token.
- **Nota fiscal:** `ASAAS_NFSE_SERVICE_ID` (ou `_CODE` + `_NAME`) e `ASAAS_NFSE_TAXES`, definidos pela contabilidade. Sem eles a nota fica "pendente de configuração" e a venda continua.
- **Segurança:** a chave só existe na variável do servidor; o webhook é aceito apenas com o header `asaas-access-token` correto; eventos repetidos são ignorados pelo id (`media_payment_events`).
- **Referência:** https://docs.asaas.com (consultada em 14/12/2026).

## 2.2 WhatsApp — atendimento pelos agentes (0.9.0)
- **Para que serve:** o agente de atendimento responde quem escreve para o número da Bluemotion, registra o lead no CRM (empresa, contato e oportunidade em "Primeiro contato"), avisa a equipe e passa a conversa para uma pessoa quando precisa. A equipe acompanha e responde em `/whatsapp`.
- **API:** oficial da Meta (Cloud API). `POST /{PHONE_NUMBER_ID}/messages` com token Bearer; webhook verificado por `hub.verify_token`/`hub.challenge` e assinado com `X-Hub-Signature-256` (HMAC-SHA256 com o segredo do app). Endereço: `https://SEU-DOMINIO/api/whatsapp/webhook`, campo `messages`.
- **Regras do WhatsApp aplicadas pelo sistema:** texto livre só dentro de 24 h da última mensagem da pessoa; a empresa só inicia conversa com quem aceitou receber mensagens, e com modelo aprovado; SAIR/PARAR/STOP descadastra na hora. Empresas pesquisadas sem permissão não são contatadas pelo WhatsApp.
- **Custo:** a Meta cobra por mensagem entregue. O sistema usa o custo informado em cada mensagem (categoria e tipo) com a tabela configurada em `/whatsapp/configuracoes` (padrão: marketing R$ 0,3217; utilidade e serviço R$ 0,0350) e respeita o teto mensal, se definido.
- **Variáveis:** `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (e opcional `WHATSAPP_GRAPH_VERSION`), nos serviços web e worker.
- **Número que já está no aplicativo WhatsApp Business (0.10.0):** a Meta só liga esse número à API (coexistência) por um Solution Partner ou Tech Provider. O sistema fala com a 360dialog quando existe `WHATSAPP_D360_API_KEY` (o segredo do webhook é derivado dela com a `ENCRYPTION_KEY`; `WHATSAPP_PROVIDER` e `WHATSAPP_WEBHOOK_SECRET` são opcionais): envio por `POST https://waba-v2.360dialog.io/messages` com `D360-API-KEY`, mesmo formato da Cloud API; o webhook é conectado pelo botão em `/whatsapp/configuracoes` (`POST /v1/configs/webhook` com o cabeçalho secreto `x-bluemotion-webhook`). As mensagens que a equipe manda pelo celular chegam como `smb_message_echoes`, entram na conversa e pausam o agente naquela conversa (12 h por padrão). No aplicativo, deixam de funcionar mensagens temporárias, visualização única, localização em tempo real e listas de transmissão; ligações, etiquetas, respostas rápidas, catálogo e grupos continuam. O aplicativo precisa ser aberto ao menos a cada 13 dias (360dialog).
- **Zernio (0.11.0, caminho em uso pela Bluemotion):** o número foi ligado em coexistência pela Zernio. Basta `WHATSAPP_ZERNIO_API_KEY` (web e worker). O sistema descobre a conta de WhatsApp da chave (`GET /v1/accounts?platform=whatsapp`; com mais de uma, `WHATSAPP_ZERNIO_ACCOUNT_ID`), responde em `POST /v1/inbox/conversations/{conversationId}/messages` e abre conversa com modelo em `POST /v1/inbox/conversations`. O botão "Conectar o webhook na Zernio" cria/atualiza o webhook (`/v1/webhooks/settings`) com os eventos `message.received`, `message.sent`, `message.delivered`, `message.read`, `message.failed` e um segredo derivado da chave; cada chamada é conferida pela `X-Zernio-Signature` (HMAC-SHA256 hex do corpo). `message.sent` com `source: whatsapp_business_app` (celular) ou `sentVia: human` (painel da Zernio) pausa o agente; o eco dos envios do próprio sistema (`sentVia: api`) é ignorado. Em coexistência a Zernio não marca como lida (o celular controla a leitura).
- **Referência:** developers.facebook.com/documentation/business-messaging/whatsapp (consultada em 14 e 15/12/2026), docs.360dialog.com (15/12/2026), docs.zernio.com e o SDK `@zernio/node` 0.4.193 (15/12/2026).

## 3. Fase 3 — integrações a implementar

Para cada uma, a implementação começa pela conferência da documentação oficial **vigente** e do plano contratado. Nada abaixo foi presumido como liberado.

| Integração | Finalidade | Tipo / autenticação | Dependências e limitações conhecidas | Status |
|---|---|---|---|---|
| **Google Drive** | Origem da migração: hoje as planilhas, contratos e brutos de vídeo da Bluemotion estão em contas Gmail | Google Drive API, OAuth | Projeto no Google Cloud, tela de consentimento | A planejar (migração) |
| **Canva** | Buscar, criar e exportar designs com a marca | Canva Connect API (OAuth por usuário); MCP oficial do Canva para uso assistido | Recursos variam por plano (ex.: modelos de marca); app precisa de revisão do Canva para uso amplo | A verificar plano |
| **Adobe** (Premiere, After Effects, Photoshop, Illustrator, InDesign, Media Encoder) | Pastas de projeto, exportações e tarefas repetitivas | Plugins UXP e scripts locais, numa ponte segura no computador de edição; APIs de nuvem da Adobe apenas onde houver | Automação limitada ao que cada app expõe; exige instalação local | A desenhar por aplicativo |
| **Google Ads / Analytics / Perfil da Empresa** | Indicadores de campanhas e do perfil | APIs Google, OAuth | Google Ads exige *developer token* aprovado | A planejar |
| **Meta** (Facebook, Instagram, Ads) | Métricas de páginas, contas e campanhas | Graph API da Meta, OAuth | App Meta, verificação da empresa, **App Review** das permissões | A planejar |
| **WhatsApp Business Platform** (oficial) | Receber e responder, vincular conversas a clientes, modelos aprovados, follow-up | Cloud API + webhooks | Número dedicado, verificação, modelos aprovados, janela de atendimento de 24 h, cobrança por mensagem conforme a tabela da Meta para o Brasil (conferir na contratação). **Sem soluções não oficiais** | A planejar; relação com o "Meu Assessor IA" a decidir |
| **Sistema financeiro atual** | Contas a pagar/receber e fluxo de caixa realizados | Depende do sistema | Aguardando saber qual é; inclui a plataforma própria de fornecedores e pagamentos | Bloqueado: informação pendente |
| **Assinatura digital** | Contratos e propostas assinados | Fornecedores nacionais com API (a comparar na Fase 3) | Custo por envelope ou plano | A comparar |

---

## 4. Fontes oficiais de dados (proposta)

| Categoria | Fonte oficial | Observação |
|---|---|---|
| Identidade e acesso | Microsoft Entra ID (quando registrado); até lá, usuários do sistema | O login por senha continua disponível como contingência |
| E-mail e agenda | Outlook / Microsoft 365 | O sistema não duplica e-mails; guarda vínculos |
| Documentos | **Decisão pendente:** hoje estão no Google Drive pessoal; o prompt indica SharePoint/OneDrive | Recomendação: SharePoint, com migração organizada por cliente e projeto |
| CRM | **BLUEMOTION OS** (não há CRM em uso além de planilhas) | Confirmar |
| Financeiro | Sistema atual / plataforma de fornecedores | Integrar antes de construir |
| Projetos e execução | BLUEMOTION OS | — |
| Criação | Canva e Adobe | O sistema guarda referências e status |
