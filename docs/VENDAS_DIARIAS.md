# Vendas do dia

Rotina em que o Agente Comercial escolhe as empresas, escreve e acompanha; uma pessoa aprova cada mensagem, envia e fecha. Tela: **Comercial › Vendas do dia** (`/comercial/vendas`).

## O que acontece em um dia útil
| Hora | O quê | Onde |
|---|---|---|
| 6h30 | Se faltam empresas para a semana, procura novas na web, com fonte pública (só com a pesquisa web ligada; sem ela, avisa) | `agentes.prospeccao_diaria` |
| 8h | Escolhe as empresas e escreve: respostas, retornos vencidos e primeiros contatos | `agentes.comercial_diario` |
| Durante o dia | A direção aprova, ajusta ou recusa cada mensagem, envia e registra respostas | tela |
| A cada 20 min | Lê as respostas no Outlook conectado | `comercial.verificar_respostas` |
| 18h | Resumo para a direção | `comercial.resumo_vendas` |

Em feriado nacional a rotina, a prospecção e o resumo não rodam.

## Regras (em `src/server/sales/rules.ts`, sem depender do modelo)
- **Aprovação:** toda mensagem passa pela central de aprovações (`approvals.decide`), qualquer que seja a política cadastrada. Só uma mensagem aprovada pode ser enviada ou registrada como enviada, e depois de aprovada o texto não muda.
- **Cadência:** até 3 mensagens sem resposta, com 3 e 5 dias úteis entre elas. Depois, a decisão é de uma pessoa.
- **Uma por vez:** uma mensagem em aberto por empresa (índice único no banco).
- **Meta:** primeiros contatos por semana (padrão 20, teto 50, ajustável na tela). O que espera aprovação ocupa vaga: fila parada não cresce.
- **Destinatário:** copiado do cadastro ou informado por uma pessoa. O agente nunca escreve endereço.
- **Texto:** recusa preço, desconto, promessa, anexo, link, campo por preencher e texto quase igual ao de outra empresa.
- **Etapas da equipe:** em reunião, briefing, preparação de proposta e negociação final, o agente não escreve.
- **Descadastro:** quem pede para não receber contato sai da rotina para sempre (`companies.contact_opt_out_at`).
- **IA:** se a pessoa pergunta se fala com uma IA, o agente não escreve; a resposta é de uma pessoa.
- **WhatsApp:** não é usado para o primeiro contato.

## Envio
- **Sem Microsoft 365:** a tela abre o e-mail pronto no aparelho, ou a página da empresa com o texto copiado. A pessoa envia e toca em **Já enviei**.
- **Com Microsoft 365** (`MS_*` configuradas e a conta conectada): **Aprovar e enviar** manda pelo Outlook de quem aprovou. Se o Outlook não confirmar, a mensagem espera conferência e nunca é reenviada sozinha.

## Limites conhecidos
- A leitura de respostas procura pelo endereço que recebeu a mensagem; resposta vinda de outro endereço é registrada à mão.
- A qualidade dos textos com o modelo real precisa ser medida nos primeiros dias.

## Empresas sem contato

Uma empresa só entra na escolha do dia com um canal oficial no cadastro (e-mail da empresa ou de um contato, página ou telefone). As outras ficam em **Falta o contato**, na mesma tela, com quem já foi cliente primeiro.
