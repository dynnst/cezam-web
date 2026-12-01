import { describe, expect, it } from 'vitest';
import { parseTcmbXml } from '../tcmbService';

const SAMPLE_TCMB_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Tarih_Date Tarih="01.12.2026" Date="12/01/2026" Bulten_No="2026/226">
  <Currency CrossOrder="0" Kod="USD" CurrencyCode="USD">
    <Unit>1</Unit>
    <ForexBuying>50.7466</ForexBuying>
    <ForexSelling>50.8380</ForexSelling>
    <BanknoteBuying>50.7111</BanknoteBuying>
    <BanknoteSelling>50.9143</BanknoteSelling>
  </Currency>
  <Currency CrossOrder="9" Kod="EUR" CurrencyCode="EUR">
    <Unit>1</Unit>
    <ForexBuying>55.3807</ForexBuying>
    <ForexSelling>55.4804</ForexSelling>
    <BanknoteBuying>55.3419</BanknoteBuying>
    <BanknoteSelling>55.5636</BanknoteSelling>
  </Currency>
  <Currency CrossOrder="10" Kod="GBP" CurrencyCode="GBP">
    <Unit>1</Unit>
    <ForexBuying>66.2236</ForexBuying>
    <ForexSelling>66.5688</ForexSelling>
    <BanknoteBuying>66.1772</BanknoteBuying>
    <BanknoteSelling>66.6686</BanknoteSelling>
  </Currency>
</Tarih_Date>`;

describe('tcmbService BanknoteSelling parser', () => {
  it('extracts Efektif Satış (BanknoteSelling) rather than Forex or Buying rates', () => {
    const parsed = parseTcmbXml(SAMPLE_TCMB_XML);
    expect(parsed).not.toBeNull();
    expect(parsed?.date).toBe('01.12.2026');
    expect(parsed?.bulletinNo).toBe('2026/226');
    expect(parsed?.exchange.USD).toBeCloseTo(50.9143, 4);
    expect(parsed?.exchange.EUR).toBeCloseTo(55.5636, 4);
    expect(parsed?.exchange.GBP).toBeCloseTo(66.6686, 4);
    expect(parsed?.exchange.TRY).toBe(1);
  });

  it('returns null when BanknoteSelling nodes are missing', () => {
    expect(parseTcmbXml('<invalid />')).toBeNull();
  });
});
