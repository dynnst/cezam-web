export interface TcmbRatesResult {
  source: string;
  date: string;
  bulletinNo: string;
  fetchedAt: string;
  exchange: {
    USD: number;
    EUR: number;
    GBP: number;
    TRY: number;
  };
  fromCache?: boolean;
}

const TCMB_TODAY_XML_URL = 'https://www.tcmb.gov.tr/kurlar/today.xml';
const TCMB_CACHE_KEY = 'cezam_tcmb_banknote_selling_v1';
const CACHE_TTL_MS = 30 * 60 * 1000;

function extractTagAttr(tag: string, name: string): string {
  const match = new RegExp(`${name}="([^"]+)"`, 'i').exec(tag);
  return match ? match[1].trim() : '';
}

function parseNumberSafe(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const parsed = Number.parseFloat(raw.trim().replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function extractCurrencyBanknoteSelling(xml: string, code: 'USD' | 'EUR' | 'GBP'): number | null {
  const blockMatch = new RegExp(
    `<Currency\\b[^>]*CurrencyCode="${code}"[^>]*>([\\s\\S]*?)</Currency>`,
    'i'
  ).exec(xml);
  if (!blockMatch) return null;

  const body = blockMatch[1];
  const unitMatch = /<Unit>\s*([^<\s]+)\s*<\/Unit>/i.exec(body);
  const unit = parseNumberSafe(unitMatch?.[1]) ?? 1;

  // Strictly read TCMB BanknoteSelling (Efektif Satış), never BanknoteBuying or ForexSelling.
  const sellingMatch = /<BanknoteSelling>\s*([^<\s]*)\s*<\/BanknoteSelling>/i.exec(body);
  const val = parseNumberSafe(sellingMatch?.[1]);
  if (!val) return null;

  return Number((val / unit).toFixed(4));
}

/** Parses TCMB today.xml and extracts Efektif Satış (BanknoteSelling) for USD, EUR, GBP. */
export function parseTcmbXml(xmlText: string): TcmbRatesResult | null {
  if (!xmlText || !xmlText.includes('<Tarih_Date')) return null;

  const rootMatch = /<Tarih_Date\b[^>]*>/i.exec(xmlText);
  const rootTag = rootMatch ? rootMatch[0] : '';
  const date = extractTagAttr(rootTag, 'Tarih') || extractTagAttr(rootTag, 'Date');
  const bulletinNo = extractTagAttr(rootTag, 'Bulten_No');

  const usd = extractCurrencyBanknoteSelling(xmlText, 'USD');
  const eur = extractCurrencyBanknoteSelling(xmlText, 'EUR');
  const gbp = extractCurrencyBanknoteSelling(xmlText, 'GBP');

  if (!usd || !eur || !gbp) return null;

  return {
    source: 'TCMB Efektif Satış (BanknoteSelling)',
    date,
    bulletinNo,
    fetchedAt: new Date().toISOString(),
    exchange: {
      USD: usd,
      EUR: eur,
      GBP: gbp,
      TRY: 1,
    },
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: 'no-store' });
  } finally {
    window.clearTimeout(timer);
  }
}

function readCachedTcmb(): TcmbRatesResult | null {
  try {
    const raw = localStorage.getItem(TCMB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TcmbRatesResult;
    if (!parsed?.exchange?.USD || !parsed?.exchange?.EUR || !parsed?.exchange?.GBP) return null;
    const age = Date.now() - Date.parse(parsed.fetchedAt || '');
    if (!Number.isFinite(age) || age > CACHE_TTL_MS) return null;
    return { ...parsed, fromCache: true };
  } catch {
    return null;
  }
}

function saveCachedTcmb(result: TcmbRatesResult): void {
  try {
    localStorage.setItem(TCMB_CACHE_KEY, JSON.stringify(result));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches TCMB Efektif Satış (BanknoteSelling) rates:
 * 1) Live TCMB today.xml (direct or CORS relay)
 * 2) Bundled ./data/tcmb_rates.json synced from TCMB today.xml during CI/schedule
 */
export async function fetchTcmbBanknoteSelling(forceRefresh = false): Promise<TcmbRatesResult | null> {
  if (!forceRefresh) {
    const cached = readCachedTcmb();
    if (cached) return cached;
  }

  const encodedTcmb = encodeURIComponent(TCMB_TODAY_XML_URL);
  const xmlCandidates = [
    TCMB_TODAY_XML_URL,
    `https://api.allorigins.win/raw?url=${encodedTcmb}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodedTcmb}`,
  ];

  for (const url of xmlCandidates) {
    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) continue;
      const xml = await res.text();
      const parsed = parseTcmbXml(xml);
      if (parsed) {
        saveCachedTcmb(parsed);
        return parsed;
      }
    } catch {
      // try next endpoint
    }
  }

  try {
    const res = await fetchWithTimeout('./data/tcmb_rates.json', 3500);
    if (res.ok) {
      const json = (await res.json()) as Partial<TcmbRatesResult>;
      if (json.exchange?.USD && json.exchange?.EUR && json.exchange?.GBP) {
        const result: TcmbRatesResult = {
          source: json.source ?? 'TCMB Efektif Satış (BanknoteSelling)',
          date: json.date ?? '',
          bulletinNo: json.bulletinNo ?? '',
          fetchedAt: json.fetchedAt ?? new Date().toISOString(),
          exchange: {
            USD: Number(json.exchange.USD),
            EUR: Number(json.exchange.EUR),
            GBP: Number(json.exchange.GBP),
            TRY: 1,
          },
        };
        saveCachedTcmb(result);
        return result;
      }
    }
  } catch {
    // fallback unavailable
  }

  return null;
}
