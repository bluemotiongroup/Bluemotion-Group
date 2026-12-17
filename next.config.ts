import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

const securityHeaders = [
  // Só o próprio sistema pode exibir suas telas em moldura (a Bluemotion Experience atravessa a tela e mostra a tela real).
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self' https://login.microsoftonline.com",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // Imagem Docker define NEXT_OUTPUT=standalone (servidor enxuto); plataformas que rodam `npm start` usam o modo padrão.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  poweredByHeader: false,
  serverExternalPackages: ["pdfkit", "pg", "pg-boss", "@node-rs/argon2", "pino"],
  // O leitor de Excel roda numa thread isolada a partir deste arquivo; o build precisa copiá-lo (e a biblioteca).
  outputFileTracingIncludes: { "/**/*": ["./src/server/imports/xlsx-worker.cjs", "./node_modules/xlsx/**/*"] },
  experimental: { serverActions: { bodySizeLimit: "11mb" } }, // planilhas de até 10 MB
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Texturas e imagens fixas da sede: mudam só a cada versão; o navegador guarda por uma semana
      { source: "/sede/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
      // O player das telas de LED pode ser aberto dentro do software da tela (que às vezes usa moldura/iframe).
      { source: "/tela/:path*", headers: [{ key: "X-Frame-Options", value: "ALLOWALL" }, { key: "Content-Security-Policy", value: securityHeaders.find((h) => h.key === "Content-Security-Policy")!.value.replace("frame-ancestors 'self'", "frame-ancestors *") }] },
    ];
  },
};

export default nextConfig;
