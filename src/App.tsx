import { useEffect, useMemo, useState } from 'react';
import { Calculator, Plus, Trash2, Zap } from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { AdminUsersModal } from './components/AdminUsersModal';
import { AiAssistantCard } from './components/AiAssistantCard';
import { CountrySelect } from './components/CountrySelect';
import { DateInput } from './components/DateInput';
import { HeaderBar } from './components/HeaderBar';
import { PlansModal } from './components/PlansModal';
import { PrintDialogModal } from './components/PrintDialogModal';
import { ResultCard } from './components/ResultCard';
import { ResultModal } from './components/ResultModal';
import { SystemSettingsModal } from './components/SystemSettingsModal';
import { countriesForSelection } from './engine/countryHelpers';
import { formatDate, isAfter, isChildOn, parseDate, subtractDays, todayUtc } from './engine/dateUtils';
import {
  createEmptyCezamData,
  findAuh,
  findUvr,
  getAllCountries,
  parseCezamData,
  paymentOptionsForVisa,
  PenaltyCalculator,
  usesSpecialVisaDate,
} from './engine/penaltyCalculator';
import {
  isRtlLanguage,
  localizePaymentLabel,
  type SupportedLang,
  tr,
  trValue,
} from './i18n/translations';
import {
  loadInitialCezamData,
  loadManualSettings,
  loadPrintAuthority,
  loadPublicSettingsFromFirestore,
  loadSavedLanguage,
  saveCustomCezamData,
  saveLanguage,
  saveManualSettings,
  savePrintAuthority,
  savePublicSettingsToFirestore,
} from './services/dataService';
import {
  consumeFirestoreQuota,
  subscribeFirebaseUser,
} from './services/firebaseAuthService';
import type { AiFormPrefill, AiScenarioComputation } from './services/aiAssistantService';
import {
  fetchLiveTcmbXml,
  fetchTcmbBanknoteSelling,
  type TcmbRatesResult,
} from './services/tcmbService';
import type {
  CezamData,
  DateRange,
  EntryExitRow,
  LocalUserRecord,
  ManualCalculationSettings,
  PenaltyResult,
  PrintAuthoritySettings,
} from './types/cezam';

const calculator = new PenaltyCalculator();

function makeRowId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function App() {
  const [lang, setLang] = useState<SupportedLang>(
    () => (loadSavedLanguage() as SupportedLang) || 'tr'
  );
  const [data, setData] = useState<CezamData>(() => createEmptyCezamData());
  const [manualSettings, setManualSettings] = useState<ManualCalculationSettings>(() =>
    loadManualSettings()
  );
  const [authoritySettings, setAuthoritySettings] = useState<PrintAuthoritySettings>(() =>
    loadPrintAuthority()
  );
  const [visaFee, setVisaFee] = useState<number>(0);

  const [currentUser, setCurrentUser] = useState<LocalUserRecord | null>(null);
  const [calculating, setCalculating] = useState(false);

  // Form states
  const [entryExitRows, setEntryExitRows] = useState<EntryExitRow[]>([
    { id: makeRowId(), entry: '', exit: '' },
  ]);
  const [calculateType, setCalculateType] = useState<number>(1);
  const [visa, setVisa] = useState<number>(2);
  const [consularVisaDays, setConsularVisaDays] = useState<string>('');
  const [specialVisaDate, setSpecialVisaDate] = useState<string>('');
  const [passport, setPassport] = useState<number>(1);
  const [country, setCountry] = useState<string>('');
  const [birthDate, setBirthDate] = useState<string>('');
  const [adultType, setAdultType] = useState<number>(2);
  const [paymentType, setPaymentType] = useState<number>(1);

  const [result, setResult] = useState<PenaltyResult | null>(null);
  const [lastCalculatedRanges, setLastCalculatedRanges] = useState<DateRange[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [showAccount, setShowAccount] = useState(false);
  const [showPlans, setShowPlans] = useState(false);
  const [showQuickStay, setShowQuickStay] = useState(false);
  const [quickStayExit, setQuickStayExit] = useState(() => formatDate(todayUtc()));
  const [quickStayDays, setQuickStayDays] = useState('');
  const [showAdminUsers, setShowAdminUsers] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [tcmbRates, setTcmbRates] = useState<TcmbRatesResult | null>(null);

  const isAdmin = currentUser?.role === 'admin' || currentUser?.planCode === 'admin';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    const unsub = subscribeFirebaseUser(
      (user) => setCurrentUser(user),
      (err) => console.error('Firebase auth init error:', err)
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;

    const applyCountrySelection = (targetData: CezamData) => {
      const list = countriesForSelection(getAllCountries(targetData));
      if (list.length > 0) {
        setCountry((prev) => prev || list[0]);
      }
    };

    // 1. Hydrate bundled CEZAM data immediately (<100ms) so Country selector & tkod are never empty.
    loadInitialCezamData().then((loaded) => {
      if (!active) return;
      setData(loaded);
      setDataReady(true);
      if (loaded.tgvh.length > 0) {
        setVisaFee((prev) => prev || loaded.tgvh[loaded.tgvh.length - 1].price);
      }
      applyCountrySelection(loaded);
    });

    // 2. Apply same-origin TCMB Efektif Satış rates immediately, then check live XML in background.
    fetchTcmbBanknoteSelling(false).then((tcmb) => {
      if (!active || !tcmb?.exchange) return;
      setTcmbRates(tcmb);
      setData((prev) => ({
        ...prev,
        exchange: { ...prev.exchange, ...tcmb.exchange },
      }));
    });

    fetchLiveTcmbXml().then((liveTcmb) => {
      if (!active || !liveTcmb?.exchange) return;
      setTcmbRates(liveTcmb);
      setData((prev) => ({
        ...prev,
        exchange: { ...prev.exchange, ...liveTcmb.exchange },
      }));
    });

    // 3. Merge Firestore live parameters in background without blocking initial UI render.
    loadPublicSettingsFromFirestore().then((remote) => {
      if (!active || !remote) return;
      setData((prev) => ({
        ...prev,
        params: remote.params ?? prev.params,
        defterPrice:
          typeof remote.defterPrice === 'number' && remote.defterPrice > 0
            ? remote.defterPrice
            : prev.defterPrice,
      }));
      if (typeof remote.visaFee === 'number' && remote.visaFee > 0) {
        setVisaFee(remote.visaFee);
      }
      if (remote.manualSettings) setManualSettings(remote.manualSettings);
      if (remote.authoritySettings) setAuthoritySettings(remote.authoritySettings);
    });

    return () => {
      active = false;
    };
  }, []);

  const showToast = (msgOrKey: string) => {
    const resolved = tr(lang, msgOrKey);
    const text = resolved === msgOrKey ? msgOrKey : resolved;
    setToast(text);
    window.setTimeout(() => {
      setToast((curr) => (curr === text ? null : curr));
    }, 3400);
  };

  const handleLangChange = (next: SupportedLang) => {
    setLang(next);
    saveLanguage(next);
  };

  const selectableCountries = useMemo(
    () => countriesForSelection(getAllCountries(data)),
    [data]
  );

  const paymentOptions = useMemo(() => paymentOptionsForVisa(visa), [visa]);

  const parsedBirthDate = useMemo(() => parseDate(birthDate), [birthDate]);

  const handleBirthDateChange = (val: string) => {
    setBirthDate(val);
    const parsed = parseDate(val);
    if (parsed) {
      setAdultType(isChildOn(parsed, todayUtc()) ? 1 : 2);
    }
  };

  const handleVisaChange = (nextVisa: number) => {
    setVisa(nextVisa);
    if (nextVisa === 5) {
      setAdultType(1);
    }
    const opts = paymentOptionsForVisa(nextVisa);
    if (opts.length > 0) {
      setPaymentType(opts[0].value);
    }
    if (nextVisa === 7 && entryExitRows.length > 1) {
      setEntryExitRows((rows) => [rows[0]]);
    }
  };

  const handleAddRow = () => {
    if (visa === 7) {
      showToast('msg_v84_single');
      return;
    }
    setEntryExitRows((prev) => {
      const next = [...prev, { id: makeRowId(), entry: '', exit: '' }];
      if (next.length > 1 && calculateType === 1) {
        setCalculateType(2);
      }
      return next;
    });
  };

  const handleRemoveRow = (id: string) => {
    if (entryExitRows.length <= 1) {
      showToast('msg_minimum_row');
      return;
    }
    setEntryExitRows((prev) => prev.filter((r) => r.id !== id));
  };

  const localizeError = (rawErr: string): string => {
    if (rawErr.startsWith('error_row_date:')) {
      const idx = rawErr.split(':')[1] || '1';
      return trValue(lang, 'error_row_date', idx);
    }
    const translated = tr(lang, rawErr);
    return translated === rawErr ? rawErr : translated;
  };

  const handleApplyAiPrefill = (
    prefill: AiFormPrefill,
    computation: AiScenarioComputation
  ) => {
    setError(null);
    setEntryExitRows(
      prefill.entryExitRows.map((pair) => ({
        id: makeRowId(),
        entry: pair.entry,
        exit: pair.exit,
      }))
    );
    setCountry(prefill.country);
    setVisa(prefill.visa);
    setConsularVisaDays(prefill.consularVisaDays);
    setSpecialVisaDate(prefill.specialVisaDate);
    setPassport(prefill.passport);
    setCalculateType(prefill.calculateType);
    setBirthDate(prefill.birthDate);
    setAdultType(prefill.adultType);
    setPaymentType(prefill.paymentType);
    setResult(computation.primaryResult);
    setLastCalculatedRanges(
      prefill.entryExitRows
        .map((pair) => {
          const entry = parseDate(pair.entry);
          const exit = parseDate(pair.exit);
          return entry && exit ? { entry, exit } : null;
        })
        .filter((item): item is DateRange => item !== null)
    );
  };

  const handleCalculate = async () => {
    if (calculating) return;
    setError(null);
    try {
      const parsedRanges: DateRange[] = entryExitRows.map((row, index) => {
        const entry = parseDate(row.entry);
        const exit = parseDate(row.exit);
        if (!entry || !exit) {
          throw new Error(`error_row_date:${index + 1}`);
        }
        if (isAfter(entry, exit)) {
          throw new Error('error_date_order');
        }
        return { entry, exit };
      });
      parsedRanges.sort((a, b) => a.entry.getTime() - b.entry.getTime());

      let calculationRanges = parsedRanges;
      if (visa === 7 && parsedRanges.length > 1) {
        throw new Error('error_v84_single');
      }

      if (usesSpecialVisaDate(visa)) {
        const noticeDt = parseDate(specialVisaDate);
        if (!noticeDt) {
          throw new Error('error_notice_date');
        }
        const lastExit = parsedRanges.reduce(
          (latest, r) => (isAfter(r.exit, latest) ? r.exit : latest),
          parsedRanges[0].exit
        );
        calculationRanges = [{ entry: noticeDt, exit: lastExit }];
      }

      const cDays = Number.parseInt(consularVisaDays, 10) || 0;
      if (visa === 3 && cDays <= 0) {
        throw new Error('error_consular_days');
      }

      const activeCountry = country || selectableCountries[0] || '';
      if (!isAdmin) {
        const hasMainRule =
          visa === 5 ||
          findUvr(data, activeCountry, passport, visa, calculateType) !== null ||
          ([4, 8, 10, 11, 12, 13, 14, 15].includes(visa) &&
            (findUvr(data, activeCountry, passport, 2, 1) !== null ||
              findUvr(data, activeCountry, passport, 1, 1) !== null));
        const hasMainFee = findAuh(data, activeCountry) !== null;
        if (!hasMainRule || !hasMainFee) {
          throw new Error('error_data_missing');
        }
      }

      const calcResult = calculator.calculate(
        {
          country: activeCountry,
          passport,
          visa,
          consularVisaDays: cDays,
          calculateType,
          adultType,
          entryExitPairs: calculationRanges,
          manualRule: {
            country: activeCountry || 'Manuel',
            calculateType,
            passportType: passport,
            visaStatus: visa,
            day: 180,
            longStay: manualSettings.longStay,
            oneTime: manualSettings.oneTime,
            visaFeeEnabled: visaFee > 0 ? 1 : 0,
          },
          manualAuh: {
            country: activeCountry,
            firstMonth: manualSettings.firstMonth,
            monthStep: manualSettings.monthStep,
            dayStart: manualSettings.dayStart,
            dayStep: manualSettings.dayStep,
            currency: manualSettings.currency,
          },
          exchange: data.exchange,
          defterPrice: data.defterPrice,
          visaFee,
          paymentType,
        },
        data
      );

      // Firebase Kota ve Oturum Kontrolu
      if (!currentUser?.uid) {
        showToast('msg_login_required');
        setShowAccount(true);
        return;
      }

      setCalculating(true);
      const quota = await consumeFirestoreQuota(currentUser.uid);
      if (!quota.allowed) {
        showToast(quota.reasonKey);
        if (quota.reasonKey === 'msg_login_required') {
          setShowAccount(true);
        }
        return;
      }

      setCurrentUser(quota.user);
      setResult(calcResult);
      setLastCalculatedRanges(calculationRanges);
      setShowResultModal(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setResult(null);
      setError(localizeError(msg));
    } finally {
      setCalculating(false);
    }
  };

  const handleImportJsonFile = async (file: File) => {
    if (!isAdmin) {
      showToast('Bu alan sadece admin tarafından kullanılabilir.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseCezamData(JSON.parse(text) as Record<string, unknown>);
      setData(parsed);
      saveCustomCezamData(parsed);
      if (parsed.tgvh.length > 0) {
        setVisaFee(parsed.tgvh[parsed.tgvh.length - 1].price);
      }
      showToast(`JSON yüklendi (${parsed.uvr.length} UVR, ${parsed.auh.length} AUH)`);
    } catch {
      showToast('Geçersiz JSON dosyası.');
    }
  };

  return (
    <div className="app-shell">
      <HeaderBar
        lang={lang}
        onChangeLang={handleLangChange}
        borderGate={authoritySettings.borderGate}
        currentUser={currentUser}
        onOpenAccount={() => setShowAccount(true)}
        onOpenPlans={() => setShowPlans(true)}
        onOpenAdminUsers={() => setShowAdminUsers(true)}
        onOpenSettings={() => setShowSettings(true)}
        onImportJsonFile={handleImportJsonFile}
      />

      <main className="main-container">
        <AiAssistantCard
          lang={lang}
          data={data}
          dataReady={dataReady}
          manualSettings={manualSettings}
          visaFee={visaFee}
          currentUser={currentUser}
          isAdmin={isAdmin}
          onUserUpdated={setCurrentUser}
          onApplyPrefill={handleApplyAiPrefill}
          onOpenAccount={() => setShowAccount(true)}
          onOpenPlans={() => setShowPlans(true)}
        />

        <section className="card">
          <div className="section-title">
            <span>{tr(lang, 'date_and_type')}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={handleAddRow}
              >
                <Plus size={15} />
                {tr(lang, 'add_entry_exit')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{
                  padding: '6px 12px',
                  fontSize: 12.5,
                  background: '#fef3c7',
                  color: '#92400e',
                  borderColor: '#f59e0b',
                }}
                onClick={() => {
                  const firstExit = entryExitRows[0]?.exit?.trim();
                  setQuickStayExit(firstExit || formatDate(todayUtc()));
                  setShowQuickStay(true);
                }}
              >
                <Zap size={15} />
                Gün ile Hızlı Hesapla
              </button>
            </div>
          </div>

          {entryExitRows.map((row, idx) => {
            const isFirst = idx === 0;
            return (
              <div key={row.id} className="entry-row-card">
                <div className="entry-row-grid">
                  <DateInput
                    label={tr(lang, isFirst ? 'last_entry' : 'past_entry')}
                    value={row.entry}
                    onChange={(val) =>
                      setEntryExitRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, entry: val } : r))
                      )
                    }
                  />
                  <DateInput
                    label={tr(lang, isFirst ? 'last_exit' : 'past_exit')}
                    value={row.exit}
                    onChange={(val) =>
                      setEntryExitRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, exit: val } : r))
                      )
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    title={tr(lang, 'delete_row')}
                    onClick={() => handleRemoveRow(row.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="form-grid" style={{ marginTop: 14 }}>
            <div className="field">
              <label>{tr(lang, 'calculation_type')}</label>
              <select
                className="select"
                value={calculateType}
                onChange={(e) => setCalculateType(Number(e.target.value))}
              >
                <option value={1}>{tr(lang, 'normal_calculation')}</option>
                <option value={2}>{tr(lang, 'rule_180')}</option>
                <option value={3}>{tr(lang, 'rule_30')}</option>
                <option value={4}>{tr(lang, 'daily_penalty')}</option>
                <option value={5}>{tr(lang, 'belarus_rule')}</option>
              </select>
            </div>

            <div className="field">
              <label>{tr(lang, 'visa')}</label>
              <select
                className="select"
                value={visa}
                onChange={(e) => handleVisaChange(Number(e.target.value))}
              >
                <option value={1}>{tr(lang, 'visa_required')}</option>
                <option value={2}>{tr(lang, 'visa_exempt')}</option>
                <option value={3}>{tr(lang, 'consular_visa')}</option>
                <option value={4}>{tr(lang, 'residence_permit')}</option>
                <option value={5}>{tr(lang, 'born_in_turkey')}</option>
                <option value={7}>{tr(lang, 'conditional_entry')}</option>
                <option value={8}>{tr(lang, 'work_permit')}</option>
                <option value={9}>V-157</option>
                <option value={10}>V-69</option>
                <option value={11}>V-137 {tr(lang, 'unlimited')}</option>
                <option value={12}>V-88</option>
                <option value={13}>V-137 {tr(lang, 'limited')}</option>
                <option value={14}>{tr(lang, 'residence_permit')} V-157</option>
                <option value={15}>V-69 Tebliğ</option>
              </select>
            </div>

            {visa === 3 && (
              <div className="field full">
                <label>{tr(lang, 'consular_days')}</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  value={consularVisaDays}
                  onChange={(e) => setConsularVisaDays(e.target.value)}
                />
              </div>
            )}

            {usesSpecialVisaDate(visa) && (
              <div className="field full">
                <DateInput
                  label={tr(lang, 'notice_date')}
                  value={specialVisaDate}
                  onChange={setSpecialVisaDate}
                />
              </div>
            )}

            <div className="field">
              <label>{tr(lang, 'passport')}</label>
              <select
                className="select"
                value={passport}
                onChange={(e) => setPassport(Number(e.target.value))}
              >
                <option value={1}>{tr(lang, 'ordinary_passport')}</option>
                <option value={2}>{tr(lang, 'diplomatic_passport')}</option>
                <option value={3}>{tr(lang, 'service_passport')}</option>
                <option value={4}>{tr(lang, 'official_passport')}</option>
                <option value={5}>{tr(lang, 'stateless')}</option>
                <option value={6}>{tr(lang, 'seaman')}</option>
              </select>
            </div>

            <div className="field">
              <label>{tr(lang, 'country')}</label>
              {!dataReady ? (
                <div className="input" style={{ color: '#64748b' }}>
                  ...
                </div>
              ) : selectableCountries.length > 0 ? (
                <CountrySelect
                  countries={selectableCountries}
                  value={country || selectableCountries[0]}
                  onChange={setCountry}
                  lang={lang}
                />
              ) : (
                <input
                  type="text"
                  className="input"
                  placeholder={tr(lang, 'manual_country')}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              )}
            </div>

            <DateInput
              label={tr(lang, 'birth_date')}
              value={birthDate}
              onChange={handleBirthDateChange}
            />

            <div className="field">
              <label>
                {tr(lang, parsedBirthDate ? 'person_type_auto' : 'person_type')}
              </label>
              <select
                className="select"
                value={adultType}
                disabled={parsedBirthDate !== null}
                onChange={(e) => setAdultType(Number(e.target.value))}
              >
                <option value={1}>{tr(lang, 'child')}</option>
                <option value={2}>{tr(lang, 'adult')}</option>
              </select>
            </div>

            <div className="field full">
              <label>{tr(lang, 'payment_status')}</label>
              <select
                className="select"
                value={
                  paymentOptions.some((o) => o.value === paymentType)
                    ? paymentType
                    : paymentOptions[0]?.value ?? 1
                }
                onChange={(e) => setPaymentType(Number(e.target.value))}
              >
                {paymentOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {localizePaymentLabel(lang, opt.label)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <button type="button" disabled={calculating || !dataReady} className="btn btn-primary" onClick={handleCalculate}>
              <Calculator size={18} />
              {calculating ? 'Hesaplanıyor...' : tr(lang, 'calculate')}
            </button>
          </div>
        </section>

        {error && <div className="error-banner">{error}</div>}

        {result && (
          <ResultCard
            lang={lang}
            result={result}
            isAdmin={isAdmin}
            showPrint={isAdmin}
            onPrint={() => setShowPrint(true)}
          />
        )}

        <div className="data-footer">
          {tcmbRates
            ? `TCMB Efektif Satış${tcmbRates.date ? ` (${tcmbRates.date})` : ''}: USD ${tcmbRates.exchange.USD.toFixed(4)} • EUR ${tcmbRates.exchange.EUR.toFixed(4)} • GBP ${tcmbRates.exchange.GBP.toFixed(4)}`
            : `USD ${Number(data.exchange.USD ?? 1).toFixed(4)} • EUR ${Number(data.exchange.EUR ?? 1).toFixed(4)} • GBP ${Number(data.exchange.GBP ?? 1).toFixed(4)}`}
          {' • '}
          {data.generatedAt
            ? trValue(lang, 'data_date', data.generatedAt)
            : tr(lang, 'add_data_hint')}
          {' • '}
          <a href="./privacy.html" target="_blank" rel="noreferrer" style={{ color: '#0a7cff' }}>
            Gizlilik Politikası
          </a>
        </div>
      </main>

      {showAccount && (
        <AccountModal
          lang={lang}
          currentUser={currentUser}
          onUserChanged={setCurrentUser}
          onClose={() => setShowAccount(false)}
          onOpenPlans={() => setShowPlans(true)}
          onNotify={showToast}
        />
      )}

      {showPlans && (
        <PlansModal
          lang={lang}
          currentUser={currentUser}
          onClose={() => setShowPlans(false)}
          onGoToAccount={() => setShowAccount(true)}
        />
      )}

      {showAdminUsers && isAdmin && (
        <AdminUsersModal
          lang={lang}
          onClose={() => setShowAdminUsers(false)}
          onNotify={showToast}
        />
      )}

      {showSettings && isAdmin && (
        <SystemSettingsModal
          lang={lang}
          data={data}
          visaFee={visaFee}
          manualSettings={manualSettings}
          authoritySettings={authoritySettings}
          tcmbRates={tcmbRates}
          onTcmbUpdated={setTcmbRates}
          onClose={() => setShowSettings(false)}
          onNotify={showToast}
          onSave={async (next) => {
            setData(next.data);
            saveCustomCezamData(next.data);
            setVisaFee(next.visaFee);
            setManualSettings(next.manualSettings);
            saveManualSettings(next.manualSettings);
            setAuthoritySettings(next.authoritySettings);
            savePrintAuthority(next.authoritySettings);
            try {
              await savePublicSettingsToFirestore(
                {
                  params: next.data.params,
                  exchange: next.data.exchange,
                  defterPrice: next.data.defterPrice,
                  visaFee: next.visaFee,
                  manualSettings: next.manualSettings,
                  authoritySettings: next.authoritySettings,
                },
                'admin'
              );
            } catch (err) {
              console.error('Firestore settings sync error:', err);
            }
          }}
        />
      )}

      {showPrint && result && isAdmin && (
        <PrintDialogModal
          result={result}
          country={country}
          entryDate={lastCalculatedRanges.length > 0 ? formatDate(lastCalculatedRanges[0].entry) : '-'}
          birthDate={birthDate}
          paymentType={paymentType}
          isChild={adultType === 1}
          approver={currentUser?.email ?? ''}
          authority={authoritySettings}
          onBirthDateChange={handleBirthDateChange}
          onClose={() => setShowPrint(false)}
          onNotify={showToast}
        />
      )}

      {showResultModal && result && (
        <ResultModal
          lang={lang}
          result={result}
          isAdmin={isAdmin}
          showPrint={isAdmin}
          onPrint={() => setShowPrint(true)}
          onClose={() => setShowResultModal(false)}
        />
      )}

      {showQuickStay && (
        <div className="modal-backdrop" onClick={() => setShowQuickStay(false)}>
          <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                <Zap size={18} color="#d97706" />
                <span>Çoklu Giriş-Çıkış (Gün Sayısı ile Hızlı Hesapla)</span>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowQuickStay(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gap: 12 }}>
              <div style={{ fontSize: 12.5, background: '#f8fafc', padding: 10, borderRadius: 8, borderLeft: '3px solid #f59e0b' }}>
                <strong>Neden yapıldı?</strong> Pasaportunda çok sayıda (15–20+) giriş-çıkışı olan yolcularda tek tek tarih girmek zaman kaybına yol açtığı için sadece son 180 gün içindeki toplam kalış gününü girerek giriş tarihini otomatik oluşturur.
              </div>
              <div className="entry-row-grid">
                <DateInput
                  label="Son Çıkış Tarihi"
                  value={quickStayExit}
                  onChange={setQuickStayExit}
                />
                <div className="field">
                  <label>Toplam Kalış Günü (Örn: 115)</label>
                  <input
                    type="number"
                    className="input"
                    min={1}
                    max={3650}
                    placeholder="Örn: 115"
                    value={quickStayDays}
                    onChange={(e) => setQuickStayDays(e.target.value)}
                  />
                </div>
              </div>
              {(() => {
                const parsedExit = parseDate(quickStayExit);
                const d = Number.parseInt(quickStayDays, 10);
                if (parsedExit && Number.isFinite(d) && d > 0) {
                  return (
                    <div style={{ fontSize: 13, color: '#047857', fontWeight: 600 }}>
                      Otomatik Giriş Tarihi: {formatDate(subtractDays(parsedExit, d))}
                    </div>
                  );
                }
                return null;
              })()}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowQuickStay(false)}>
                  Vazgeç
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const parsedExit = parseDate(quickStayExit);
                    const d = Number.parseInt(quickStayDays, 10);
                    if (!parsedExit || !Number.isFinite(d) || d <= 0) {
                      showToast('Geçerli bir çıkış tarihi ve kalış günü giriniz.');
                      return;
                    }
                    const autoEntry = formatDate(subtractDays(parsedExit, d));
                    setEntryExitRows([{ id: makeRowId(), entry: autoEntry, exit: formatDate(parsedExit) }]);
                    setShowQuickStay(false);
                    showToast('Giriş tarihi otomatik atandı.');
                  }}
                >
                  Tarihi Uygula
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}

export default App;
