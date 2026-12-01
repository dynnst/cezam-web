import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { firestoreDb } from '../config/firebase';
import { createEmptyCezamData, parseCezamData } from '../engine/penaltyCalculator';
import type { CezamData, ManualCalculationSettings, PrintAuthoritySettings } from '../types/cezam';

const STORAGE_KEYS = {
  cezamData: 'cezam_web_data_v2',
  manualSettings: 'cezam_web_manual_settings_v1',
  printAuthority: 'cezam_web_print_authority_v2',
  exchangeOverrides: 'cezam_web_exchange_v1',
  defterOverride: 'cezam_web_defter_v1',
  visaFeeOverride: 'cezam_web_visafee_v1',
  language: 'cezam_web_lang_v1',
};

export const DEFAULT_MANUAL_SETTINGS: ManualCalculationSettings = {
  oneTime: 90,
  longStay: 90,
  firstMonth: 0,
  monthStep: 0,
  dayStart: 0,
  dayStep: 0,
  currency: 'USD',
};

export const DEFAULT_PRINT_AUTHORITY: PrintAuthoritySettings = {
  borderGate: '',
  valilik: '',
  buro: '',
  officerTitle: 'Pasaport Kontrol Polisi',
  legalNoticeText:
    '6458 sayılı Yabancılar ve Uluslararası Koruma Kanunun 9 uncu ve 54 üncü maddeleri uyarınca gerçekleştirilen değerlendirme neticesinde giriş yasağı ve idari para cezası kararı tebliğ edilmiştir.',
  legalAppealText:
    'İşbu karara karşı tebliğ tarihinden itibaren 30 gün içinde yetkili İdare Mahkemesine iptal davası açma hakkınız bulunmaktadır. Dava açılması kararın icrasını kendiliğinden durdurmaz.',
};

export async function loadInitialCezamData(): Promise<CezamData> {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.cezamData);
    if (saved) {
      const parsed = parseCezamData(JSON.parse(saved) as Record<string, unknown>);
      if (parsed.uvr.length > 0 && parsed.tkod.length > 0) {
        return parsed;
      }
      localStorage.removeItem(STORAGE_KEYS.cezamData);
    }
  } catch {
    localStorage.removeItem(STORAGE_KEYS.cezamData);
  }

  try {
    const response = await fetch('./data/cezam_data.json', { cache: 'no-cache' });
    if (!response.ok) return createEmptyCezamData();
    const raw = (await response.json()) as Record<string, unknown>;
    return parseCezamData(raw);
  } catch {
    return createEmptyCezamData();
  }
}

export async function resetToBundledCezamData(): Promise<CezamData> {
  localStorage.removeItem(STORAGE_KEYS.cezamData);
  localStorage.removeItem(STORAGE_KEYS.exchangeOverrides);
  localStorage.removeItem(STORAGE_KEYS.defterOverride);
  localStorage.removeItem(STORAGE_KEYS.visaFeeOverride);
  const response = await fetch('./data/cezam_data.json', { cache: 'no-cache' });
  if (!response.ok) return createEmptyCezamData();
  const raw = (await response.json()) as Record<string, unknown>;
  return parseCezamData(raw);
}

export function saveCustomCezamData(data: CezamData): void {
  if (data.uvr.length === 0 || data.tkod.length === 0) return;
  const raw = {
    version: data.version,
    generatedAt: data.generatedAt ?? new Date().toISOString().slice(0, 19),
    params: data.params,
    countries: data.embeddedCountries,
    exchange: data.exchange,
    defter: { price: data.defterPrice, currency: 'TRY' },
    tgvh: data.tgvh.map((t) => ({ year: t.year, price: t.price, currency: 'TRY' })),
    uvr: data.uvr,
    auh: data.auh,
    tkod: data.tkod,
  };
  localStorage.setItem(STORAGE_KEYS.cezamData, JSON.stringify(raw));
}

export function loadManualSettings(): ManualCalculationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.manualSettings);
    if (raw) return { ...DEFAULT_MANUAL_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_MANUAL_SETTINGS };
}

export function saveManualSettings(settings: ManualCalculationSettings): void {
  localStorage.setItem(STORAGE_KEYS.manualSettings, JSON.stringify(settings));
}

export function loadPrintAuthority(): PrintAuthoritySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.printAuthority);
    if (raw) return { ...DEFAULT_PRINT_AUTHORITY, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_PRINT_AUTHORITY };
}

export function savePrintAuthority(settings: PrintAuthoritySettings): void {
  localStorage.setItem(STORAGE_KEYS.printAuthority, JSON.stringify(settings));
}

export function loadSavedLanguage(): string {
  return localStorage.getItem(STORAGE_KEYS.language) ?? 'tr';
}

export function saveLanguage(lang: string): void {
  localStorage.setItem(STORAGE_KEYS.language, lang);
}

export interface RemotePublicSettings {
  params?: CezamData['params'];
  exchange?: Record<string, number>;
  defterPrice?: number;
  visaFee?: number;
  manualSettings?: ManualCalculationSettings;
  authoritySettings?: PrintAuthoritySettings;
}

export async function loadPublicSettingsFromFirestore(): Promise<RemotePublicSettings | null> {
  try {
    const snap = await getDoc(doc(firestoreDb, 'settings', 'public'));
    if (!snap.exists()) return null;
    return snap.data() as RemotePublicSettings;
  } catch {
    return null;
  }
}

export async function savePublicSettingsToFirestore(
  payload: RemotePublicSettings,
  updatedByEmail: string
): Promise<void> {
  await setDoc(
    doc(firestoreDb, 'settings', 'public'),
    {
      ...payload,
      updatedAt: serverTimestamp(),
      updatedBy: updatedByEmail,
    },
    { merge: true }
  );
}
