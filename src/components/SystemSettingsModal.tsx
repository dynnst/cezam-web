import React, { useState } from 'react';
import { Download, RefreshCw, RotateCcw, Save, Settings, Upload, X } from 'lucide-react';
import { asDouble, asInt, parseCezamData } from '../engine/penaltyCalculator';
import { type SupportedLang, tr } from '../i18n/translations';
import { resetToBundledCezamData } from '../services/dataService';
import { fetchTcmbBanknoteSelling, type TcmbRatesResult } from '../services/tcmbService';
import type { CezamData, ManualCalculationSettings, PrintAuthoritySettings } from '../types/cezam';

interface SystemSettingsModalProps {
  lang: SupportedLang;
  data: CezamData;
  visaFee: number;
  manualSettings: ManualCalculationSettings;
  authoritySettings: PrintAuthoritySettings;
  tcmbRates: TcmbRatesResult | null;
  onTcmbUpdated: (next: TcmbRatesResult) => void;
  onSave: (next: {
    data: CezamData;
    visaFee: number;
    manualSettings: ManualCalculationSettings;
    authoritySettings: PrintAuthoritySettings;
  }) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const SystemSettingsModal: React.FC<SystemSettingsModalProps> = ({
  lang,
  data,
  visaFee: initialVisaFee,
  manualSettings: initialManual,
  authoritySettings: initialAuthority,
  tcmbRates,
  onTcmbUpdated,
  onSave,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'rates' | 'manual' | 'authority' | 'data'>('rates');
  const [tcmbLoading, setTcmbLoading] = useState(false);
  const [usd, setUsd] = useState(String(data.exchange.USD ?? 1));
  const [eur, setEur] = useState(String(data.exchange.EUR ?? 1));
  const [gbp, setGbp] = useState(String(data.exchange.GBP ?? 1));
  const [defterPrice, setDefterPrice] = useState(String(data.defterPrice));
  const [visaFee, setVisaFee] = useState(String(initialVisaFee));
  const [v137Fine, setV137Fine] = useState(String(data.params.v137IdariCeza));
  const [fDay9, setFDay9] = useState(String(data.params.fGrubuDay9Kat));
  const [gBase, setGBase] = useState(String(data.params.kabahatlerM32Ceza));

  const [manual, setManual] = useState<ManualCalculationSettings>({ ...initialManual });
  const [auth, setAuth] = useState<PrintAuthoritySettings>({ ...initialAuthority });
  const [draftData, setDraftData] = useState<CezamData>(data);

  const handleSave = () => {
    const nextData: CezamData = {
      ...draftData,
      params: {
        v137IdariCeza: asDouble(v137Fine) || 20605,
        fGrubuDay9Kat: asDouble(fDay9) || 467.6,
        kabahatlerM32Ceza: asDouble(gBase) || 1854,
      },
      exchange: {
        USD: asDouble(usd) || 1,
        EUR: asDouble(eur) || 1,
        GBP: asDouble(gbp) || 1,
        TRY: 1,
      },
      defterPrice: asDouble(defterPrice),
    };
    onSave({
      data: nextData,
      visaFee: asDouble(visaFee),
      manualSettings: manual,
      authoritySettings: auth,
    });
    onNotify('Sistem ayarları tarayıcıya kaydedildi.');
    onClose();
  };

  const handleExportJson = () => {
    const raw = {
      version: draftData.version,
      generatedAt: draftData.generatedAt ?? new Date().toISOString().slice(0, 19),
      params: {
        v137IdariCeza: asDouble(v137Fine),
        fGrubuDay9Kat: asDouble(fDay9),
        kabahatlerM32Ceza: asDouble(gBase),
      },
      countries: draftData.embeddedCountries,
      exchange: {
        EUR: asDouble(eur),
        USD: asDouble(usd),
        GBP: asDouble(gbp),
      },
      defter: { price: asDouble(defterPrice), currency: 'TRY' },
      tgvh: draftData.tgvh.map((t) => ({ year: t.year, price: t.price, currency: 'TRY' })),
      uvr: draftData.uvr,
      auh: draftData.auh,
      tkod: draftData.tkod,
    };
    const blob = new Blob([JSON.stringify(raw, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cezam_data_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseCezamData(JSON.parse(text) as Record<string, unknown>);
      setDraftData(parsed);
      setUsd(String(parsed.exchange.USD ?? 1));
      setEur(String(parsed.exchange.EUR ?? 1));
      setGbp(String(parsed.exchange.GBP ?? 1));
      setDefterPrice(String(parsed.defterPrice));
      setV137Fine(String(parsed.params.v137IdariCeza));
      setFDay9(String(parsed.params.fGrubuDay9Kat));
      setGBase(String(parsed.params.kabahatlerM32Ceza));
      onNotify(`JSON yüklendi (${parsed.uvr.length} UVR, ${parsed.auh.length} AUH). Kaydet'e basın.`);
    } catch {
      onNotify('JSON dosyası okunamadı.');
    }
  };

  const handleReset = async () => {
    const fresh = await resetToBundledCezamData();
    setDraftData(fresh);
    setUsd(String(fresh.exchange.USD ?? 1));
    setEur(String(fresh.exchange.EUR ?? 1));
    setGbp(String(fresh.exchange.GBP ?? 1));
    setDefterPrice(String(fresh.defterPrice));
    setV137Fine(String(fresh.params.v137IdariCeza));
    setFDay9(String(fresh.params.fGrubuDay9Kat));
    setGBase(String(fresh.params.kabahatlerM32Ceza));
    if (fresh.tgvh.length > 0) {
      setVisaFee(String(fresh.tgvh[fresh.tgvh.length - 1].price));
    }
    onNotify('Varsayılan 2026 CEZAM verilerine sıfırlandı.');
  };

  const handleFetchTcmb = async () => {
    setTcmbLoading(true);
    try {
      const fresh = await fetchTcmbBanknoteSelling(true);
      if (!fresh) {
        onNotify('TCMB Efektif Satış verisi alınamadı.');
        return;
      }
      setUsd(fresh.exchange.USD.toFixed(4));
      setEur(fresh.exchange.EUR.toFixed(4));
      setGbp(fresh.exchange.GBP.toFixed(4));
      onTcmbUpdated(fresh);
      onNotify(
        `TCMB Efektif Satış (${fresh.date || 'güncel'}) çekildi: USD ${fresh.exchange.USD.toFixed(4)}, EUR ${fresh.exchange.EUR.toFixed(4)}, GBP ${fresh.exchange.GBP.toFixed(4)}. Kaydet'e basın.`
      );
    } finally {
      setTcmbLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>
            <Settings size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {tr(lang, 'settings')}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="tabs">
            <button type="button" className={`tab-btn ${tab === 'rates' ? 'active' : ''}`} onClick={() => setTab('rates')}>
              Kurlar & Tarife
            </button>
            <button type="button" className={`tab-btn ${tab === 'manual' ? 'active' : ''}`} onClick={() => setTab('manual')}>
              Manuel Varsayılanlar
            </button>
            <button type="button" className={`tab-btn ${tab === 'authority' ? 'active' : ''}`} onClick={() => setTab('authority')}>
              Kapı & Tutanak Ayarları
            </button>
            <button type="button" className={`tab-btn ${tab === 'data' ? 'active' : ''}`} onClick={() => setTab('data')}>
              JSON Veri Yönetimi
            </button>
          </div>

          {tab === 'rates' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="info-banner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <strong>TCMB Efektif Satış (Banknote Selling):</strong>{' '}
                  {tcmbRates
                    ? `${tcmbRates.date || 'Güncel'}${tcmbRates.bulletinNo ? ` • Bülten ${tcmbRates.bulletinNo}` : ''}`
                    : 'Canlı veri bekleniyor'}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={tcmbLoading}
                  onClick={handleFetchTcmb}
                >
                  <RefreshCw size={14} className={tcmbLoading ? 'spin' : ''} />
                  {tcmbLoading ? 'Çekiliyor...' : "TCMB'den Şimdi Çek"}
                </button>
              </div>
              <div className="form-grid">
              <div className="field">
                <label>USD Kuru (TRY)</label>
                <input type="text" className="input" value={usd} onChange={(e) => setUsd(e.target.value)} />
              </div>
              <div className="field">
                <label>EUR Kuru (TRY)</label>
                <input type="text" className="input" value={eur} onChange={(e) => setEur(e.target.value)} />
              </div>
              <div className="field">
                <label>GBP Kuru (TRY)</label>
                <input type="text" className="input" value={gbp} onChange={(e) => setGbp(e.target.value)} />
              </div>
              <div className="field">
                <label>Defter Bedeli (TRY)</label>
                <input type="text" className="input" value={defterPrice} onChange={(e) => setDefterPrice(e.target.value)} />
              </div>
              <div className="field">
                <label>Tek Giriş Vize Harcı / TGVH (TRY)</label>
                <input type="text" className="input" value={visaFee} onChange={(e) => setVisaFee(e.target.value)} />
              </div>
              <div className="field">
                <label>V-137 İdari Para Cezası (TRY)</label>
                <input type="text" className="input" value={v137Fine} onChange={(e) => setV137Fine(e.target.value)} />
              </div>
              <div className="field">
                <label>F Grubu (Norveç vb.) 9. Gün Katsayısı (TRY)</label>
                <input type="text" className="input" value={fDay9} onChange={(e) => setFDay9(e.target.value)} />
              </div>
              <div className="field">
                <label>G Grubu Kabahatler m.32 Tabanı (TRY)</label>
                <input type="text" className="input" value={gBase} onChange={(e) => setGBase(e.target.value)} />
              </div>
            </div>
            </div>
          )}

          {tab === 'manual' && (
            <div className="form-grid">
              <div className="field">
                <label>Manuel Tek Sefer Kalış (Gün)</label>
                <input
                  type="number"
                  className="input"
                  value={manual.oneTime}
                  onChange={(e) => setManual({ ...manual, oneTime: asInt(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>Manuel Dönem Toplamı (Gün)</label>
                <input
                  type="number"
                  className="input"
                  value={manual.longStay}
                  onChange={(e) => setManual({ ...manual, longStay: asInt(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>İlk Ay Tutarı</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={manual.firstMonth}
                  onChange={(e) => setManual({ ...manual, firstMonth: asDouble(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>Sonraki Her Ay Tutarı</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={manual.monthStep}
                  onChange={(e) => setManual({ ...manual, monthStep: asDouble(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>Gün Başlangıç Tutarı</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={manual.dayStart}
                  onChange={(e) => setManual({ ...manual, dayStart: asDouble(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>Günlük Artış</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={manual.dayStep}
                  onChange={(e) => setManual({ ...manual, dayStep: asDouble(e.target.value) })}
                />
              </div>
              <div className="field full">
                <label>Manuel Para Birimi</label>
                <select
                  className="select"
                  value={manual.currency}
                  onChange={(e) => setManual({ ...manual, currency: e.target.value })}
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="TRY">TRY</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'authority' && (
            <div className="form-grid">
              <div className="field full">
                <label>Kurum / Birim Adı (Opsiyonel)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Örn: Birim veya Şube Adı"
                  value={auth.borderGate}
                  onChange={(e) => setAuth({ ...auth, borderGate: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Valilik / İl</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Örn: İl Valiliği"
                  value={auth.valilik}
                  onChange={(e) => setAuth({ ...auth, valilik: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Büro Amirliği</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Örn: İlgili Büro"
                  value={auth.buro}
                  onChange={(e) => setAuth({ ...auth, buro: e.target.value })}
                />
              </div>
              <div className="field full">
                <label>Memur Unvanı</label>
                <input
                  type="text"
                  className="input"
                  value={auth.officerTitle}
                  onChange={(e) => setAuth({ ...auth, officerTitle: e.target.value })}
                />
              </div>
              <div className="field full">
                <label>Hukuki Tebliğ Metni (Sayfa 3)</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={auth.legalNoticeText}
                  onChange={(e) => setAuth({ ...auth, legalNoticeText: e.target.value })}
                />
              </div>
              <div className="field full">
                <label>Yargı Yolu / İtiraz Metni (Sayfa 3)</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={auth.legalAppealText}
                  onChange={(e) => setAuth({ ...auth, legalAppealText: e.target.value })}
                />
              </div>
            </div>
          )}

          {tab === 'data' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 13.5, color: '#5a697d' }}>
                Yüklü veri: <strong>{draftData.embeddedCountries.length}</strong> ülke,{' '}
                <strong>{draftData.uvr.length}</strong> vize kuralı,{' '}
                <strong>{draftData.auh.length}</strong> tarife kuralı,{' '}
                <strong>{draftData.tkod.length}</strong> tahdit kodu.
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={15} /> JSON Dosyası İçe Aktar
                  <input
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImportJson(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button type="button" className="btn btn-secondary" onClick={handleExportJson}>
                  <Download size={15} /> Güncel JSON Dışa Aktar
                </button>
                <button type="button" className="btn btn-danger-outline" onClick={handleReset}>
                  <RotateCcw size={15} /> Varsayılan 2026 Verisine Sıfırla
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {tr(lang, 'close')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleSave} style={{ background: '#0a7cff', color: '#fff', borderColor: '#0a7cff' }}>
            <Save size={15} /> Kaydet
          </button>
        </div>
      </div>
    </div>
  );
};
