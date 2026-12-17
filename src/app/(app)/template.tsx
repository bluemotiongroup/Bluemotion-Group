/** Cada troca de tela monta este invólucro de novo: a tela nova entra com um leve movimento (globals.css, .bm-page). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="bm-page">{children}</div>;
}
