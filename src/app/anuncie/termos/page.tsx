import { TERMS_VERSION, GLOBAL_FORBIDDEN } from "@/server/media/rules";

export const metadata = { title: "Termos de veiculação" };

export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl space-y-4 text-[15px] leading-relaxed">
      <h1 className="font-display text-[28px] font-semibold">Termos de veiculação em telas de LED</h1>
      <p className="text-sm text-ink-3">Versão {TERMS_VERSION}</p>
      <h2 className="font-semibold">1. O que é contratado</h2>
      <p>Veiculação de um anúncio em imagem estática, sem som, nas telas escolhidas, durante o período contratado: uma inserção com a duração indicada em cada ciclo da tela, no horário de funcionamento informado na página de reserva.</p>
      <h2 className="font-semibold">2. Conteúdo</h2>
      <p>O anunciante é responsável pela arte, pelas informações e pelos direitos de uso de marcas, imagens e pessoas. Não são aceitos: {GLOBAL_FORBIDDEN.join("; ")}. Nas telas dos shoppings e no painel do centro de Sumaré também não são aceitos produtos ou serviços vendidos nos shoppings, listados na página de reserva.</p>
      <p>A arte é verificada automaticamente antes da cobrança. Arte recusada não gera cobrança. A Bluemotion pode retirar do ar, a qualquer momento, anúncio que descumpra estas regras ou por ordem de autoridade ou do local onde a tela está; se a retirada não for por descumprimento das regras pelo anunciante, o valor do período não veiculado é devolvido.</p>
      <h2 className="font-semibold">3. Pagamento e nota fiscal</h2>
      <p>O pagamento é feito à vista pelo Asaas (Pix, boleto ou cartão), com vencimento em 2 dias. Sem pagamento no prazo, a reserva expira e a vaga é liberada. A nota fiscal de serviço é emitida depois do pagamento.</p>
      <h2 className="font-semibold">4. Veiculação e comprovação</h2>
      <p>O anúncio entra na programação automaticamente no primeiro dia do período. A página da reserva mostra as exibições registradas pelas próprias telas. Se uma tela ficar fora do ar por falha da Bluemotion, o anunciante pode pedir compensação equivalente em dias de veiculação ou devolução proporcional.</p>
      <h2 className="font-semibold">5. Cancelamento</h2>
      <p>Antes do início do período, o cancelamento dá direito à devolução integral. Depois do início, não há devolução do período já veiculado. Quem contrata como consumidor mantém os direitos previstos no Código de Defesa do Consumidor, inclusive o de arrependimento em compras feitas pela internet.</p>
      <h2 className="font-semibold">6. Dados pessoais</h2>
      <p>Nome, CPF ou CNPJ, e-mail e telefone são usados apenas para executar a veiculação, cobrar, emitir a nota fiscal e cumprir obrigações legais, e são compartilhados só com o processador de pagamento (Asaas).</p>
      <h2 className="font-semibold">7. Foro</h2>
      <p>Fica eleito o foro da comarca de Sumaré (SP), ressalvados os direitos do consumidor.</p>
    </article>
  );
}
