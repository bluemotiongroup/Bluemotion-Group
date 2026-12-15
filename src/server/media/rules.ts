/**
 * Regras de conteúdo da venda automática de anúncios. São aplicadas sem aprovação humana, por isso
 * o padrão é conservador: na dúvida, o anúncio é recusado (e nada é cobrado).
 */

export const TERMS_VERSION = "2026-12-15";

/** Categorias que o anunciante pode escolher. Só serviços: os produtos vendidos nos shoppings ficam de fora. */
export const AD_CATEGORIES = [
  "Educação (escolas, cursos, faculdades)",
  "Saúde (clínicas, consultórios, laboratórios, hospitais)",
  "Odontologia",
  "Estética e bem-estar (serviços)",
  "Imóveis (construtoras, imobiliárias, loteamentos)",
  "Veículos (concessionárias, revendas, oficinas)",
  "Serviços financeiros e seguros",
  "Serviços profissionais (advocacia, contabilidade, consultoria)",
  "Construção e reforma (serviços)",
  "Eventos, shows e festas",
  "Turismo e hotelaria",
  "Utilidade pública (campanhas não eleitorais)",
  "Indústria e serviços para empresas",
  "Internet e telecomunicações (planos e serviços)",
  "Outros serviços",
] as const;

/** Proibido em qualquer tela, para qualquer anunciante. */
export const GLOBAL_FORBIDDEN = [
  "propaganda eleitoral, partidária ou de candidatos",
  "cigarros, tabaco, narguilé e cigarros eletrônicos (vapes)",
  "bebidas alcoólicas",
  "apostas, bets, jogos de azar, rifas e loterias",
  "armas, munições e artigos de defesa",
  "conteúdo adulto, sexual ou com nudez",
  "medicamentos",
  "conteúdo violento, discriminatório, ofensivo ou que zombe de pessoas ou grupos",
  "promessas enganosas: cura, emagrecimento garantido, ganho ou renda garantida, pirâmides",
  "imitação de placas, semáforos ou sinalização de trânsito",
  "marcas, imagens ou pessoas usadas sem autorização aparente",
] as const;

/**
 * Produtos e serviços vendidos nos shoppings (ParkCity Sumaré e Mogi Mirim): não podem ser anunciados
 * nas telas dos pontos com a restrição ligada. Lista editável em Mídia LED › Regras.
 * Base: mix público do ParkCity Sumaré (supermercado Savegnago, Renner, Riachuelo, Kalunga, Americanas,
 * Centauro, Cobasi, praça de alimentação, cinema) e o mix típico de shopping, inclusive academia.
 */
export const DEFAULT_SHOPPING_RESTRICTIONS = [
  "alimentos, bebidas e qualquer produto de supermercado",
  "produtos de limpeza e higiene pessoal",
  "moda, roupas e roupas íntimas",
  "calçados, bolsas e malas",
  "acessórios, bijuterias, joias, relógios e óculos",
  "perfumaria e cosméticos",
  "farmácia e drogaria",
  "artigos esportivos",
  "papelaria, material de escritório, livros e informática",
  "eletrônicos, celulares, eletrodomésticos e games",
  "brinquedos",
  "utilidades domésticas, cama, mesa, banho, móveis e decoração",
  "pet shop (produtos e serviços)",
  "restaurantes, lanchonetes, fast food, cafeterias, doces e sorvetes",
  "cinema",
  "academias de ginástica",
  "lojas de departamento e magazines",
  "outros shoppings centers",
] as const;

/** Palavras que recusam o pedido antes mesmo de analisar a arte (descrição do anúncio e nome do anunciante). */
const FORBIDDEN_WORDS: { re: RegExp; why: string }[] = [
  { re: /\b(vot[eoa]|candidat|elei[cç]|partido|deputad|vereador|prefeit[oa] \d|senador)/i, why: "propaganda eleitoral ou partidária" },
  { re: /\b(cerveja|chopp?|vinho|vodka|whisk|cacha[cç]a|drinks?|bebida alco)/i, why: "bebidas alcoólicas" },
  { re: /\b(cigarr|tabaco|vape|pod descart|narguil|tabacaria)/i, why: "cigarros e tabaco" },
  { re: /\b(bet|bets|aposta|cassino|tigrinho|loteria|rifa|bingo)\b/i, why: "apostas e jogos de azar" },
  { re: /\b(arma|muni[cç][aã]o|pistola|airsoft|calibre)\b/i, why: "armas e munições" },
  { re: /\b(sex|er[oó]tic|adult[oa]s?|acompanhante|motel)/i, why: "conteúdo adulto" },
  { re: /\b(rem[eé]dio|medicamento|farm[aá]cia|drogaria)/i, why: "medicamentos e farmácia" },
  { re: /\b(renda garantida|lucro garantido|ganhe dinheiro|cura (de|do|da)|emagre[cç]a \d)/i, why: "promessa enganosa" },
];

export function screenWordsCheck(text: string): string[] {
  const out = new Set<string>();
  for (const w of FORBIDDEN_WORDS) if (w.re.test(text)) out.add(w.why);
  return [...out];
}

/** Proporções compatíveis (diferença de até 8%): a mesma arte serve para todas as telas da reserva. */
export function sameAspect(a: { widthPx: number; heightPx: number }, b: { widthPx: number; heightPx: number }) {
  const ra = a.widthPx / a.heightPx, rb = b.widthPx / b.heightPx;
  return Math.abs(ra - rb) / rb <= 0.08;
}

export function aspectLabel(w: number, h: number) {
  const g = (x: number, y: number): number => (y ? g(y, x % y) : x);
  const d = g(w, h);
  const [a, b] = [w / d, h / d];
  return a <= 32 && b <= 32 ? `${a}:${b}` : `${(w / h).toFixed(2)}:1`;
}
