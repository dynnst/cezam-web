import React, { useState } from 'react';
import { Copy, KeyRound, Users, X } from 'lucide-react';
import { type SupportedLang, tr } from '../i18n/translations';
import {
  adminUpsertAndAssignPlan,
  generateActivationCode,
  listUsersForAdmin,
} from '../services/quotaAuthService';
import type { LocalUserRecord, PlanCode } from '../types/cezam';

interface AdminUsersModalProps {
  lang: SupportedLang;
  onClose: () => void;
  onNotify: (msg: string) => void;
  onRefreshCurrentUser: () => void;
}

export const AdminUsersModal: React.FC<AdminUsersModalProps> = ({
  lang,
  onClose,
  onNotify,
  onRefreshCurrentUser,
}) => {
  const [users, setUsers] = useState<LocalUserRecord[]>(() => listUsersForAdmin());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [planCode, setPlanCode] = useState<PlanCode>('standard');
  const [days, setDays] = useState('30');
  const [generatedToken, setGeneratedToken] = useState('');

  const handleAssign = (e: React.FormEvent) => {
    e.preventDefault();
    const validDays = Number.parseInt(days, 10) || 30;
    const res = adminUpsertAndAssignPlan(email, planCode, validDays, password);
    if (!res.ok) {
      onNotify(res.error);
      return;
    }

    const token = generateActivationCode(res.user.email, res.user.planCode, validDays);
    setGeneratedToken(token);
    setUsers(listUsersForAdmin());
    onRefreshCurrentUser();
    onNotify(`${res.user.email} için paket güncellendi: ${res.user.planName}`);
  };

  const handleCopyToken = async () => {
    if (!generatedToken) return;
    try {
      await navigator.clipboard.writeText(generatedToken);
      onNotify('Aktivasyon kodu panoya kopyalandı.');
    } catch {
      onNotify('Kodu manuel kopyalayabilirsiniz.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>
            <Users size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {tr(lang, 'user_management')}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleAssign} className="form-grid" style={{ marginBottom: 18 }}>
            <div className="field">
              <label>Kullanıcı E-postası (Gmail)</label>
              <input
                type="email"
                className="input"
                placeholder="kullanici@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Şifre (opsiyonel, en az 6 karakter)</label>
              <input
                type="text"
                className="input"
                placeholder="Boş bırakılırsa Gmail / Kod ile girer"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Paket</label>
              <select
                className="select"
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value as PlanCode)}
              >
                <option value="standard">Standart - 1/gün</option>
                <option value="silver">Gümüş - 3/gün</option>
                <option value="gold">Altın - 5/gün</option>
                <option value="admin">Admin - Sınırsız</option>
              </select>
            </div>

            <div className="field">
              <label>Abonelik Süresi (gün)</label>
              <input
                type="number"
                min={1}
                className="input"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </div>

            <div className="field full">
              <button type="submit" className="btn btn-primary">
                <KeyRound size={16} />
                Kullanıcıyı Tanımla / Paketi Güncelle ve Aktivasyon Kodu Üret
              </button>
            </div>
          </form>

          {generatedToken && (
            <div className="card" style={{ background: '#f8fafc', padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>Kullanıcıya İletilecek Aktivasyon Kodu:</strong>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={handleCopyToken}
                >
                  <Copy size={13} /> Kopyala
                </button>
              </div>
              <div className="token-box">{generatedToken}</div>
              <div style={{ fontSize: 11.5, color: '#5a697d', marginTop: 6 }}>
                Farklı bir bilgisayardan veya telefondan giren kullanıcı bu kodu Hesap → Aktivasyon Kodu alanına yapıştırdığında paketi anında aktif olur.
              </div>
            </div>
          )}

          <h4 style={{ margin: '14px 0 8px', fontSize: 13.5 }}>Bu Cihazda Kayıtlı Kullanıcılar ({users.length})</h4>
          <div style={{ border: '1px solid #dce4f0', borderRadius: 10, overflow: 'hidden' }}>
            {users.map((u) => (
              <div
                key={u.email}
                onClick={() => {
                  setEmail(u.email);
                  setPlanCode(u.planCode);
                }}
                style={{
                  padding: '10px 12px',
                  borderBottom: '1px solid #eef2f6',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{u.email}</div>
                  <div style={{ fontSize: 12, color: '#5a697d' }}>
                    {u.role} • {u.planName} • Bitiş: {u.subscriptionExpiresAtIso.slice(0, 10)}
                  </div>
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                  {u.dailyLimit === 0 ? 'Sınırsız' : `${u.usedToday}/${u.dailyLimit} bugün`}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {tr(lang, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};
