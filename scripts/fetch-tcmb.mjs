import fs from 'node:fs';
import path from 'node:path';

const TCMB_URL = 'https://www.tcmb.gov.tr/kurlar/today.xml';
const TARGET_PATH = path.resolve('public/data/tcmb_rates.json');

function extractAttr(tag, name) {
  const match = new RegExp(`${name}="([^"]+)"`, 'i').exec(tag);
  return match ? match[1].trim() : '';
}

function extractBanknoteSelling(xml, code) {
  const blockRegex = new RegExp(
    `<Currency\\b[^>]*CurrencyCode="${code}"[^>]*>([\\s\\S]*?)</Currency>`,
    'i'
  );
  const block = blockRegex.exec(xml);
  if (!block) return null;

  const unitMatch = /<Unit>\s*([^<\s]+)\s*<\/Unit>/i.exec(block[1]);
  const unit = unitMatch ? Number.parseFloat(unitMatch[1].replace(',', '.')) || 1 : 1;

  const sellMatch = /<BanknoteSelling>\s*([^<\s]*)\s*<\/BanknoteSelling>/i.exec(block[1]);
  const rawVal = sellMatch?.[1]?.trim();
  if (!rawVal) return null;

  const num = Number.parseFloat(rawVal.replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number((num / unit).toFixed(4));
}

async function main() {
  const res = await fetch(TCMB_URL, {
    headers: { 'User-Agent': 'cezam-web-tcmb-sync/1.0' },
  });
  if (!res.ok) {
    throw new Error(`TCMB HTTP ${res.status}`);
  }
  const xml = await res.text();
  const rootMatch = /<Tarih_Date\b[^>]*>/i.exec(xml);
  const rootTag = rootMatch ? rootMatch[0] : '';
  const date = extractAttr(rootTag, 'Tarih') || extractAttr(rootTag, 'Date');
  const bulletinNo = extractAttr(rootTag, 'Bulten_No');

  const usd = extractBanknoteSelling(xml, 'USD');
  const eur = extractBanknoteSelling(xml, 'EUR');
  const gbp = extractBanknoteSelling(xml, 'GBP');

  if (!usd || !eur || !gbp) {
    throw new Error('Could not parse BanknoteSelling rates from TCMB XML');
  }

  const payload = {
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

  fs.mkdirSync(path.dirname(TARGET_PATH), { recursive: true });
  fs.writeFileSync(TARGET_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Updated ${TARGET_PATH}: ${JSON.stringify(payload)}`);
}

main().catch((err) => {
  console.error('TCMB fetch failed:', err);
  process.exit(1);
});
