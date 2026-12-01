import React, { useEffect, useState } from 'react';
import { RefreshCw, Save, Trash2, Users, X } from 'lucide-react';
import { type SupportedLang, tr } from '../i18n/translations';
import {
  adminAssignPlanInFirestore,
  adminDeleteInviteInFirestore,
  subscribeAdminDirectory,
} from '../services/firebaseAuthService';
import type { InviteRecord, LocalUserRecord, PlanCode } from '../types/cezam';

interface AdminUsersModalProps {
  lang: SupportedLang;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const AdminUsersModal: React.FC<AdminUsersModalProps> = ({
  lang,
  onClose,
  onNotify,
}) => {
  const [users, setUsers] = useState<LocalUserRecord[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | undefined>(undefined);
  const [planCode, setPlanCode] = useState<PlanCode>('standard');
  const [days, setDays] = useState('30');

  useEffect(() => {
    const unsub = subscribeAdminDirectory(
      (nextUsers) => {
        setUsers(nextUsers);
        setLoading(false);
      },
      (nextInvites) => {
        setInvites(nextInvites);
      },
      (err) => {
        onNotify(`Kullanıcı listesi yüklenemedi: ${err}`);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [onNotify]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      onNotify('Kullanıcı Gmail adresi giriniz.');
      return;
    }

    const matchedUser =
      selectedUid
        ? users.find((u) => u.uid === selectedUid)
        : users.find((u) => u.email.toLowerCase() === cleanEmail);

    setSaving(true);
    try {
      const validDays = Number.parseInt(days, 10) || 30;
      await adminAssignPlanInFirestore(cleanEmail, planCode, validDays, matchedUser?.uid);
      onNotify(`${cleanEmail} için paket veritabanında güncellendi!`);
      setSelectedUid(undefined);
      setEmail('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Paket atanamadı.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvite = async (inviteEmail: string) => {
    try {
      await adminDeleteInviteInFirestore(inviteEmail);
      onNotify(`Ön tanımlı davet silindi: ${inviteEmail}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Silinemedi.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>
            <Users size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {tr(lang, 'user_management')} (Canlı Veritabanı)
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleAssign} className="form-grid" style={{ marginBottom: 18 }}>
            <div className="field full">
              <label>Kullanıcı Gmail Adresi (Kayıtlı veya Ön Tanım)</label>
              <input
                type="email"
                className="input"
                placeholder="kullanici@gmail.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSelectedUid(undefined);
                }}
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
                max={3650}
                className="input"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </div>

            <div className="field full">
              <button type="submit" disabled={saving} className="btn btn-primary">
                <Save size={16} />
                {saving ? 'Kaydediliyor...' : 'Kullanıcı Paketini ve Kotasını Kaydet (Tüm Cihazlara Uygulanır)'}
              </button>
            </div>
          </form>

          <h4 style={{ margin: '12px 0 8px', fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
            Kayıtlı Kullanıcılar ({users.length})
            {loading && <RefreshCw size={13} className="spin" />}
          </h4>

          <div style={{ border: '1px solid #dce4f0', borderRadius: 10, overflow: 'hidden', marginBottom: 16 }}>
            {users.length === 0 ? (
              <div style={{ padding: 14, fontSize: 13, color: '#5a697d', textAlign: 'center' }}>
                {loading ? 'Yükleniyor...' : 'Henüz giriş yapmış kullanıcı yok.'}
              </div>
            ) : (
              users.map((u) => (
                <div
                  key={u.uid || u.email}
                  onClick={() => {
                    setEmail(u.email);
                    setSelectedUid(u.uid);
                    setPlanCode(u.planCode);
                  }}
                  style={{
                    padding: '10px 12px',
                    borderBottom: '1px solid #eef2f6',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                    background: selectedUid === u.uid ? '#f0f7ff' : '#fff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {u.picture && (
                      <img
                        src={u.picture}
                        alt={u.email}
                        style={{ width: 32, height: 32, borderRadius: '50%', border: '1px solid #dce4f0' }}
                      />
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                        {u.name ? `${u.name} (${u.email})` : u.email}
                      </div>
                      <div style={{ fontSize: 12, color: '#5a697d' }}>
                        {u.role} • {u.planName} • Bitiş: {u.subscriptionExpiresAtIso.slice(0, 10)}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                    {u.dailyLimit === 0 ? 'Sınırsız' : `${u.usedToday}/${u.dailyLimit} bugün`}
                  </div>
                </div>
              ))
            )}
          </div>

          {invites.length > 0 && (
            <>
              <h4 style={{ margin: '12px 0 8px', fontSize: 13.5 }}>
                Ön Tanımlı Paket Atamaları ({invites.length})
              </h4>
              <div style={{ border: '1px solid #dce4f0', borderRadius: 10, overflow: 'hidden' }}>
                {invites.map((inv) => (
                  <div
                    key={inv.email}
                    style={{
                      padding: '8px 12px',
                      borderBottom: '1px solid #eef2f6',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <strong>{inv.email}</strong> — {inv.planName} ({inv.days} gün)
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      style={{ padding: '4px 8px' }}
                      onClick={() => handleDeleteInvite(inv.email)}
                      title="Daveti Kaldır"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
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
