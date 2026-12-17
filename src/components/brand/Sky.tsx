/**
 * O céu atrás de toda tela: lua (arte da marca) no alto à direita, luz que desce em diagonal, estrelas, grão e vinheta.
 * Camada fixa e estática (estilos em globals.css, .bm-sky): nada anima, então não pesa na rolagem nem no celular.
 */
export function Sky() {
  return (
    <div aria-hidden className="bm-sky">
      <div className="bm-sky__stars" />
      <div className="bm-sky__beam" />
      <div className="bm-sky__moon" />
      <div className="bm-sky__grain" />
      <div className="bm-sky__vignette" />
    </div>
  );
}
