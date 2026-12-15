import { logger } from "../logger";

/**
 * Cliente mínimo da API do Asaas (cobrança e nota fiscal). A chave fica só na variável ASAAS_API_KEY do servidor.
 * Documentação: https://docs.asaas.com (consultada em 14/12/2026): URLs por ambiente, header access_token,
 * User-Agent obrigatório para contas novas, POST /v3/customers, /v3/payments e /v3/invoices.
 */
const UA = "BluemotionOS/0.8 (midia-led)";

export class AsaasError extends Error {
  constructor(message: string, public status: number | null) { super(message); }
}

let fetchOverride: typeof fetch | null = null;
/** Usado nos testes para simular o Asaas sem rede. */
export function setAsaasFetch(f: typeof fetch | null) { fetchOverride = f; }

export function asaasConfigured() { return Boolean(process.env.ASAAS_API_KEY && process.env.ASAAS_WEBHOOK_TOKEN); }

function baseUrl() {
  if (process.env.ASAAS_BASE_URL) return process.env.ASAAS_BASE_URL.replace(/\/$/, "");
  return process.env.ASAAS_ENV === "sandbox" ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const key = process.env.ASAAS_API_KEY;
  if (!key) throw new AsaasError("ASAAS_API_KEY não configurada", null);
  const f = fetchOverride ?? fetch;
  let res: Response;
  try {
    res = await f(`${baseUrl()}${path}`, {
      method, headers: { "content-type": "application/json", "user-agent": UA, access_token: key },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new AsaasError(`Falha de rede com o Asaas: ${(e as Error).message}`, null);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    const msg = (json.errors as { description?: string }[] | undefined)?.map((x) => x.description).join("; ") || res.statusText;
    logger.warn({ path, status: res.status, msg }, "Asaas recusou a requisição");
    throw new AsaasError(`Asaas ${res.status}: ${msg}`, res.status);
  }
  return json as T;
}

export async function createCustomer(c: { name: string; cpfCnpj: string; email: string; mobilePhone?: string | null; externalReference?: string }) {
  return call<{ id: string }>("POST", "/customers", { ...c, notificationDisabled: false });
}

/** Cobrança avulsa: o anunciante escolhe Pix, boleto ou cartão na página do Asaas (invoiceUrl). */
export async function createPayment(p: { customer: string; value: number; dueDate: string; description: string; externalReference: string }) {
  return call<{ id: string; invoiceUrl: string; status: string }>("POST", "/payments", { ...p, billingType: "UNDEFINED" });
}

export async function deletePayment(id: string) {
  return call<{ deleted: boolean }>("DELETE", `/payments/${encodeURIComponent(id)}`);
}

/** Configuração fiscal da nota de serviço (definida pela contabilidade). Sem ela, a nota não é agendada. */
export function nfseConfig() {
  const serviceId = process.env.ASAAS_NFSE_SERVICE_ID || null;
  const serviceCode = process.env.ASAAS_NFSE_SERVICE_CODE || null;
  const serviceName = process.env.ASAAS_NFSE_SERVICE_NAME || null;
  let taxes: Record<string, unknown> | null = null;
  try { taxes = process.env.ASAAS_NFSE_TAXES ? JSON.parse(process.env.ASAAS_NFSE_TAXES) : null; } catch { taxes = null; }
  if (!(serviceId || (serviceCode && serviceName)) || !taxes) return null;
  return { serviceId, serviceCode, serviceName, taxes };
}

export async function scheduleInvoice(i: { payment: string; serviceDescription: string; value: number; effectiveDate: string; externalReference: string }) {
  const cfg = nfseConfig();
  if (!cfg) return null;
  return call<{ id: string; status: string }>("POST", "/invoices", {
    ...i, observations: "Veiculação de publicidade em painel de LED.", deductions: 0,
    municipalServiceId: cfg.serviceId, municipalServiceCode: cfg.serviceId ? null : cfg.serviceCode, municipalServiceName: cfg.serviceName,
    taxes: cfg.taxes,
  });
}
