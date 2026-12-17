import type { Metadata, Viewport } from "next";
import "@fontsource-variable/sora";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Sky } from "@/components/brand/Sky";
import { PointerLight } from "@/components/brand/PointerLight";

export const metadata: Metadata = {
  title: { default: "Bluemotion OS", template: "%s · Bluemotion OS" },
  description: "Sistema operacional da Bluemotion",
  applicationName: "Bluemotion OS",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#04050E", colorScheme: "dark", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        {/* Dentro da Bluemotion Experience as telas aparecem em moldura: sem menu e barra, só o conteúdo real. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(window.self!==window.top)document.documentElement.dataset.embedded='1'}catch(e){}" }} />
      </head>
      <body><Sky /><PointerLight />{children}</body>
    </html>
  );
}
