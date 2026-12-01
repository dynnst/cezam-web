import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { openPrintWindow } from '../services/printService';
import type { PenaltyResult, PrintAuthoritySettings } from '../types/cezam';

interface PrintDialogModalProps {
  result: PenaltyResult;
  country: string;
  entryDate: string;
  birthDate: string;
  paymentType: number;
  isChild: boolean;
  approver: string;
  authority: PrintAuthoritySettings;
  onBirthDateChange: (val: string) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const PrintDialogModal: React.FC<PrintDialogModalProps> = ({
  result,
  country,
  entryDate,
  birthDate,
  paymentType,
  isChild,
  approver,
  authority,
  onBirthDateChange,
  onClose,
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [passport, setPassport] = useState('');
  const [police, setPolice] = useState('');
  const [father, setFather] = useState('');
  const [mother, setMother] = useState('');

  const handlePrint = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = openPrintWindow(
      result,
      {
        name,
        passport,
        police,
        father,
        mother,
        birthDate,
        approver,
        country,
        entryDate,
        paymentType,
        isChild,
      },
      authority
    );
    if (!ok) {
      onNotify('Tarayıcı açılır pencereyi (pop-up) engelledi. Lütfen izin verin.');
      return;
    }
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>
            <Printer size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Tutanak Bilgileri (A4 Yazdır / PDF)
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handlePrint}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="field">
              <label>Adı Soyadı / Name Surname</label>
              <input type="text" className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label>Pasaport No / Passport No</label>
              <input type="text" className="input" value={passport} onChange={(e) => setPassport(e.target.value)} />
            </div>
            <div className="field">
              <label>Pasaport Kontrol Polisi / Sicil</label>
              <input type="text" className="input" value={police} onChange={(e) => setPolice(e.target.value)} />
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Baba Adı / Father Name</label>
                <input type="text" className="input" value={father} onChange={(e) => setFather(e.target.value)} />
              </div>
              <div className="field">
                <label>Anne Adı / Mother Name</label>
                <input type="text" className="input" value={mother} onChange={(e) => setMother(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label>Doğum Tarihi / Date of Birth</label>
              <input
                type="text"
                className="input"
                placeholder="GG.AA.YYYY"
                value={birthDate}
                onChange={(e) => onBirthDateChange(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn btn-secondary" style={{ background: '#0a7cff', color: '#fff', borderColor: '#0a7cff' }}>
              <Printer size={15} /> Yazdır / PDF Kaydet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
