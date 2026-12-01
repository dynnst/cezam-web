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

async function fetchWithTimeout(url: string, timeoutMs = 3000): Promise<Response> {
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

export async function loadBundledTcmbRates(): Promise<TcmbRatesResult | null> {
  try {
    const res = await fetchWithTimeout('./data/tcmb_rates.json', 2500);
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<TcmbRatesResult>;
    if (!json.exchange?.USD || !json.exchange?.EUR || !json.exchange?.GBP) return null;
    return {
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
  } catch {
    return null;
  }
}

/** Fetches live TCMB today.xml concurrently across CORS relays without stalling page load. */
export async function fetchLiveTcmbXml(): Promise<TcmbRatesResult | null> {
  const encodedTcmb = encodeURIComponent(TCMB_TODAY_XML_URL);
  const candidates = [
    `https://api.allorigins.win/raw?url=${encodedTcmb}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodedTcmb}`,
  ];

  return new Promise((resolve) => {
    let settledCount = 0;
    let resolved = false;

    for (const url of candidates) {
      fetchWithTimeout(url, 3200)
        .then(async (res) => {
          if (!res.ok) return null;
          const xml = await res.text();
          return parseTcmbXml(xml);
        })
        .then((parsed) => {
          if (!resolved && parsed) {
            resolved = true;
            saveCachedTcmb(parsed);
            resolve(parsed);
          }
        })
        .catch(() => null)
        .finally(() => {
          settledCount += 1;
          if (!resolved && settledCount >= candidates.length) {
            resolve(null);
          }
        });
    }
  });
}

/**
 * Resolves TCMB Efektif Satış (BanknoteSelling) rates:
 * - On initial load (`forceRefresh = false`): immediately returns cache or same-origin ./data/tcmb_rates.json.
 * - On explicit refresh (`forceRefresh = true`): tries live CORS XML relays concurrently, then bundled fallback.
 */
export async function fetchTcmbBanknoteSelling(forceRefresh = false): Promise<TcmbRatesResult | null> {
  if (!forceRefresh) {
    const cached = readCachedTcmb();
    if (cached) return cached;

    const bundled = await loadBundledTcmbRates();
    if (bundled) {
      saveCachedTcmb(bundled);
      return bundled;
    }
  }

  const live = await fetchLiveTcmbXml();
  if (live) return live;

  const bundled = await loadBundledTcmbRates();
  if (bundled) {
    saveCachedTcmb(bundled);
    return bundled;
  }

  return null;
}
