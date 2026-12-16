import type { Metadata, Viewport } from "next";
import "@fontsource-variable/sora";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "BLUEMOTION OS", template: "%s · BLUEMOTION OS" },
  description: "Sistema operacional da Bluemotion",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0E1A3B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        {/* Dentro da Bluemotion Experience as telas aparecem em moldura: sem menu e barra, só o conteúdo real. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(window.self!==window.top)document.documentElement.dataset.embedded='1'}catch(e){}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
