import { foldTurkish } from '../engine/countryHelpers';
import { formatDate } from '../engine/dateUtils';
import { isPaidPaymentType } from '../engine/penaltyCalculator';
import type { PenaltyResult, PrintAuthoritySettings } from '../types/cezam';

export interface PrintPassengerInfo {
  name: string;
  passport: string;
  police: string;
  father: string;
  mother: string;
  birthDate: string;
  approver: string;
  country: string;
  entryDate: string;
  paymentType: number;
  isChild: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(val: number): string {
  return val.toFixed(2);
}

function legacyFineText(result: PenaltyResult, paymentType: number): string {
  const nonPaying = new Set([0, 3, 5, 7, 9, 11, 15]);
  const fineWithoutDefter = result.total - result.defter - result.administrativeFine;
  let text = money(fineWithoutDefter);

  if (nonPaying.has(paymentType)) {
    if (result.defter !== 0) text += '+DEF';
    if (paymentType === 5) text += '+N-96(6458/56/1-102/1-c)';
    return text;
  }

  if (result.defter !== 0) {
    text += ` + DEF ${money(result.defter)} TL`;
    if (paymentType === 4) {
      text += ` İdari para cezası: ${money(result.administrativeFine)} TL, Toplam=${money(result.total)}`;
    } else {
      text += ` Toplam=${money(result.total)}`;
    }
  } else if (paymentType === 4) {
    text += ` İdari para cezası: ${money(result.administrativeFine)} TL, Toplam=${money(result.total)}`;
  } else {
    text += ` Toplam=${money(result.total)}`;
  }
  return text;
}

export function buildViolationPrintHtml(
  result: PenaltyResult,
  info: PrintPassengerInfo,
  authority: PrintAuthoritySettings
): string {
  const paid = isPaidPaymentType(info.paymentType);
  const now = new Date();
  const todayStr = formatDate(
    new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  );
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const canEnterStr = formatDate(result.earliestReEntryDate);
  const shouldExitStr = formatDate(result.shouldExitDate);

  const fullName = info.name.trim() || '................................';
  const spaceIdx = fullName.lastIndexOf(' ');
  const firstName = spaceIdx > 0 ? fullName.slice(0, spaceIdx).trim() : fullName;
  const lastName = spaceIdx > 0 ? fullName.slice(spaceIdx + 1).trim() : '';

  const passport = info.passport.trim() || '................................';
  const police = info.police.trim() || '................................';
  const approver = info.approver.trim() || '................................';
  const father = info.father.trim() || '................................';
  const mother = info.mother.trim() || '................................';
  const birthDate = info.birthDate.trim() || '................................';
  const fineText = legacyFineText(result, info.paymentType);
  const logoSrc = new URL('./print_templates/img/goc.jpg', window.location.href).href;

  const legalNotes = [
    'İkamet Harçları 492 sayılı Harçlar kanununun 6 sayılı tarifesine göre her yıl Maliye Bakanlığınca Belirlenmektedir. / Residence Fees are determined by the Ministry of Finance every year according to the tariff no. 6 of the Fees Law No. 492.',
    'Hakkınızda tesis edilmişse, ülkemize giriş kısıtlama kararının kaldırılması amacıyla Türkiye Cumhuriyeti dış temsilciliklerine özel meşruhatlı vize için müracaat ediniz. / If an entry restriction decision has been taken against you, apply for an annotated visa to the foreign representations of the Republic of Turkey.',
    'Vize ihlali nedeniyle hakkınızda uygulanan "N" veya "Ç" tahdit kodlarıyla ilgili, 60 (altmış) gün içerisinde İdare mahkemesine başvuru yapmanız gerekmektedir. / You must apply to the Administrative Court within 60 (sixty) days regarding the "N" or "C" restriction codes.',
    "Tahdit iş ve işlemleri ile ilgili uygulamalar Göç İdaresi Genel Müdürlüğü'nün 22/07/2020 tarih ve 2020/17 sayılı genelgeye istinaden yapılmaktadır. / Applications are made in accordance with circular 2020/17.",
    'Vize ihlalinde bulunan yolcularla ilgili yurda giriş kısıtlama kararlarına ilişkin uygulama 2020/17 sayılı genelgenin Madde 6\'nın "A" ve "B" bentlerine istinaden uygulanır.',
    '6458 Sayılı Yabancılar ve Uluslararası Koruma Kanununun "9","15","102" Maddeleri. / Articles "9","15","102" of Law No. 6458.',
    '17/03/2016 tarihli ve 29656 sayılı Yabancılar ve Uluslararası Koruma Kanununun Uygulamasına İlişkin Yönetmeliğin 8. ve 9. Maddeleri.',
    "Göç İdaresi Başkanlığı'nın 06.01.2022 tarih ve V-157 İdari Takip Kodu Görüş Talebi Konulu Yazısı.",
  ];

  const hasEntryBan =
    !info.isChild &&
    result.tahditPenaltyDays > 0 &&
    foldTurkish(result.tahditCode).includes('C');

  const page1Html = `
  <section class="print-page">
    <h2 class="doc-title">VİZE İHLALİ İŞLEM FORMU / VISA VIOLATION FORM</h2>
    <table class="info-table">
      <tr><th style="width:230px">Adı Soyadı / Name/Surname</th><td>: <strong>${escapeHtml(fullName)}</strong></td></tr>
      <tr><th>Uyruğu / Nationality</th><td>: <strong>${escapeHtml(info.country)}</strong></td></tr>
      <tr><th>Pasaport No / Passport No</th><td>: <strong>${escapeHtml(passport)}</strong></td></tr>
    </table>

    <table class="grid-table">
      <tr>
        <th style="width:52%">* Ülkemize Giriş Tarihiniz ve Vize süreniz<br/><span class="en">Date of entry into country and visa validity</span></th>
        <td><strong>${escapeHtml(info.entryDate)}</strong> — <strong>${result.allowedStayDays}</strong> Gün / Day</td>
      </tr>
      <tr>
        <th>* Ülkemizden çıkış için müracaat tarihiniz<br/><span class="en">The date that you are applying to leave the country</span></th>
        <td><strong>${escapeHtml(todayStr)}</strong></td>
      </tr>
      ${
        !paid
          ? `<tr>
        <th>* Ülkemize giriş yapabileceğiniz tarih (Giriş yasağınızın otomatik iptal edileceği tarih)<br/><span class="en">The date on which the ban on entry will be automatically canceled</span></th>
        <td><strong>${escapeHtml(canEnterStr)}</strong></td>
      </tr>`
          : ''
      }
      <tr>
        <th>* Tebliğ Edilen, Tahdit Çıkış veya İkamet Teskere Bitiş Tarihi<br/><span class="en">End date of notified or limitation date or residence permit</span></th>
        <td><strong>${escapeHtml(shouldExitStr)}</strong></td>
      </tr>
      <tr>
        <th>* Ülkemizden çıkış yapmanız gereken tarih<br/><span class="en">The date that you were meant to leave the country</span></th>
        <td><strong>${escapeHtml(shouldExitStr)}</strong></td>
      </tr>
      <tr>
        <th>* Vize ihlal süreniz<br/><span class="en">Visa violation period</span></th>
        <td><strong>${result.violationDays} Gün / Day</strong></td>
      </tr>
      <tr>
        <th>* Vize ihlali için ödenecek ücret<br/><span class="en">Penalty for visa violation</span></th>
        <td style="font-size:15px"><strong>${escapeHtml(fineText)}</strong></td>
      </tr>
    </table>

    <div class="notice-box">
      ${
        paid
          ? `<p>Sayın <strong>${escapeHtml(fullName)}</strong> Ülkemizdeki yasal kalış sürenizi ihlal etmiş bulunmaktasınız. Vize ihlal ücretinizi şimdi ödediğinizden dolayı teşekkür ederiz.</p>
             <p class="en">Dear Madame/Sir <strong>${escapeHtml(fullName)}</strong> You have exceeded the legal duration of stay in our country. Thank you in advance for paying the penalty of your visa-offence.</p>`
          : `<p>Sayın <strong>${escapeHtml(fullName)}</strong> Ülkemizdeki yasal kalış sürenizi ihlal etmiş bulunmaktasınız. Vize ihlal ücretini ödemediğiniz için hakkınızda ülkemize <strong>${result.tahditPenaltyDays}</strong> Gün giriş yasağı uygulanacaktır. Hakkınızda girilecek Tahdit kodu <strong>${escapeHtml(result.tahditCode)}</strong></p>
             <p class="en">Dear Madame/Sir <strong>${escapeHtml(fullName)}</strong> You have overstayed your visa. As you have not paid the relevant fine, a ban on your re-entering Turkey will be put into practice (${result.tahditPenaltyDays} days). Entry Ban Code: <strong>${escapeHtml(result.tahditCode)}</strong></p>`
      }
    </div>

    <div class="date-row">Düzenleme Tarihi / Dated On: <strong>${escapeHtml(todayStr)}</strong></div>

    <div class="sig-grid">
      <div>
        <div><strong>Yolcu İmzası</strong></div>
        <div>Signature of passenger</div>
        <div class="sig-name">${escapeHtml(fullName)}</div>
      </div>
      <div>
        <div><strong>${escapeHtml(authority.officerTitle || 'Pasaport Kontrol Polisi')}</strong></div>
        <div>Passport police officer</div>
        <div class="sig-name">${escapeHtml(police)}</div>
      </div>
    </div>

    <div class="ack-line">Formu okudum, imzaladım ve kopyasını aldım / I have read the form, signed it, and have a copy of the form</div>
    <div class="approval-box">
      <div><strong>O N A Y</strong></div>
      <div>APPROVAL</div>
      <div class="sig-name">${escapeHtml(approver)}</div>
    </div>

    <table class="notes-table">
      ${legalNotes
        .map(
          (note, idx) =>
            `<tr><th style="width:22px">${idx + 1}</th><td>${escapeHtml(note)}</td></tr>`
        )
        .join('')}
    </table>
  </section>`;

  const foreignerTableHtml = `
    <table class="grid-table compact">
      <tr><th style="width:42%">Adı - Name</th><td colspan="3"><strong>${escapeHtml(firstName)}</strong></td></tr>
      <tr><th>Soyadı - Surname</th><td colspan="3"><strong>${escapeHtml(lastName)}</strong></td></tr>
      <tr><th>Baba Adı - Father’s Name</th><td colspan="3"><strong>${escapeHtml(father)}</strong></td></tr>
      <tr><th>Anne Adı - Mother’s Name</th><td colspan="3"><strong>${escapeHtml(mother)}</strong></td></tr>
      <tr>
        <th>Doğum Tarihi - Date of Birth</th><td><strong>${escapeHtml(birthDate)}</strong></td>
        <th>Uyruğu - Nationality</th><td><strong>${escapeHtml(info.country)}</strong></td>
      </tr>
      <tr><th>İletişim Dili - Communication Language</th><td colspan="3"><strong>${escapeHtml(info.country)}</strong></td></tr>
      <tr><th colspan="4" style="text-align:center">Karar ve Değerlendirmeye İlişkin Bilgiler - Information about the Decision and Evaluation</th></tr>
      <tr>
        <th>Giriş Yasağı Başlangıç-Bitiş Tarihi</th>
        <td><strong>${escapeHtml(todayStr)}</strong></td>
        <td colspan="2"><strong>${escapeHtml(canEnterStr)}</strong></td>
      </tr>
      <tr><th>Tahdit Kodu (Ban Code)</th><td colspan="3"><strong>${escapeHtml(result.tahditCode)}</strong></td></tr>
    </table>`;

  const valilikText = authority.valilik.trim() || '................';
  const gateMetaParts = [authority.valilik.trim(), authority.borderGate.trim(), authority.buro.trim()].filter(Boolean);
  const gateMetaText = gateMetaParts.join(' — ');

  const page2Html = !paid
    ? `
  <section class="print-page page-break">
    <img src="${logoSrc}" alt="Göç İdaresi" class="goc-logo" />
    <h3 class="doc-subtitle">İdari Para Cezalarına İlişkin N Kodlu Ön İzin Kararı Tebliğ Formu<br/><span class="en">Notification Form for Code N Preliminary Permission Decision Regarding Administrative Fines</span></h3>
    ${foreignerTableHtml}
    <div class="legal-box">
      <div class="box-title">Ön İzin Kararı - Preliminary Permission Decision</div>
      <p>6458 sayılı Yabancılar ve Uluslararası Koruma Kanunun 9 uncu maddesi uyarınca gerçekleştirilen değerlendirme neticesinde, ${escapeHtml(valilikText)} (İl Göç İdaresi Müdürlüğü) tarafından hakkınızda ön izin kararı alınmıştır. İdari para cezanızı ödememeniz nedeni ile hakkınızda alınan ön izin kararı, idari para cezasının ödendiğine ilişkin makbuzun idareye tebliğ edilmesi halinde kaldırılır.</p>
      <p>Ön izin kararına karşı tebliğ tarihinden itibaren 60 (altmış) gün içinde idare mahkemesine başvurulabilir. Mahkemeye yapılan başvurular ön izin kararını durdurmaz.</p>
    </div>
    <div class="legal-box">
      <p>Bu belge, bir nüshası yabancıya verilmek üzere iki nüsha olarak hazırlanmış olup ${escapeHtml(todayStr)} tarihinde saat ${escapeHtml(timeStr)} itibarıyla yazılı olarak tebliğ edilmiştir.</p>
    </div>
    <div class="sig-grid">
      <div><strong>Tebliğ Eden / Notifying Party</strong><div class="sig-name">${escapeHtml(approver)}</div></div>
      <div><strong>Tebellüğ Eden / Notified</strong><div class="sig-name">${escapeHtml(fullName)}</div></div>
    </div>
  </section>`
    : '';

  const page3Html = hasEntryBan
    ? `
  <section class="print-page page-break">
    <img src="${logoSrc}" alt="Göç İdaresi" class="goc-logo" />
    <h3 class="doc-subtitle">Ç Kodlu Giriş Yasağı Kararı Tebliğ Formu / Code Ç - Entry Ban Notification Form</h3>
    ${gateMetaText ? `<div class="gate-meta">${escapeHtml(gateMetaText)}</div>` : ''}
    ${foreignerTableHtml}
    <div class="legal-box">
      <div class="box-title">1. Giriş Yasağı Kararı - Entry Ban Decision</div>
      <p>${escapeHtml(authority.legalNoticeText)}</p>
      <p>Türkiye'ye giriş kısıtlama süresi içerisinde giriş yapmak istemeniz halinde, Türkiye Cumhuriyeti Dış Temsilciliklerinden amacına uygun özel meşruhatlı vize almanız gerekmektedir. Her halükarda kalış süresi her yüz seksen günde doksan günü geçemez.</p>
    </div>
    <div class="legal-box">
      <div class="box-title">2. Yargı Yoluna Başvuru - Resort to the Jurisdiction</div>
      <p>${escapeHtml(authority.legalAppealText)}</p>
      <p>6458 sayılı YUKK uyarınca giriş yasağı kararına karşı kararın tebliğinden itibaren 60 gün içinde İdare Mahkemesine başvurulabilir.</p>
    </div>
    <div class="sig-grid">
      <div><strong>Tebliğ Eden / Notifying Party</strong><div class="sig-name">${escapeHtml(approver)}</div></div>
      <div><strong>Tebellüğ Eden / Notified</strong><div class="sig-name">${escapeHtml(fullName)}</div></div>
    </div>
  </section>`
    : '';

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>Vize İhlal Tutanağı - ${escapeHtml(fullName)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; margin: 0; padding: 14px; background: #fff; }
    .print-page { max-width: 780px; margin: 0 auto 24px; }
    .page-break { page-break-before: always; padding-top: 8px; }
    .doc-title { text-align: center; font-size: 15px; margin: 0 0 14px; }
    .doc-subtitle { text-align: center; font-size: 13px; margin: 8px 0 10px; }
    .gate-meta { text-align: center; font-size: 10px; color: #334155; margin-bottom: 8px; font-weight: 700; }
    .en { font-size: 10px; color: #333; font-weight: normal; }
    .info-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    .info-table th, .info-table td { text-align: left; padding: 3px 4px; }
    .grid-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    .grid-table th, .grid-table td { border: 1px solid #444; padding: 6px 8px; text-align: left; vertical-align: top; }
    .grid-table.compact th, .grid-table.compact td { padding: 4px 6px; font-size: 10.5px; }
    .notice-box { border: 1px solid #cbd5e1; padding: 8px 10px; margin-bottom: 12px; background: #f8fafc; }
    .notice-box p { margin: 4px 0; }
    .date-row { text-align: center; margin: 12px 0; font-size: 12px; }
    .sig-grid { display: flex; justify-content: space-around; text-align: center; margin: 18px 0; gap: 20px; }
    .sig-name { margin-top: 10px; font-weight: 700; }
    .ack-line { text-align: center; font-weight: 700; margin: 10px 0; font-size: 10.5px; }
    .approval-box { text-align: center; margin: 12px 0 14px; }
    .notes-table { width: 100%; border-collapse: collapse; font-size: 9px; }
    .notes-table th, .notes-table td { border: 1px solid #666; padding: 3px 5px; text-align: left; }
    .goc-logo { height: 56px; display: block; margin: 0 auto 6px; }
    .legal-box { border: 1px solid #555; padding: 7px 9px; margin-bottom: 8px; font-size: 10px; line-height: 1.4; }
    .box-title { font-weight: 700; margin-bottom: 4px; text-align: center; }
    @media print { body { padding: 0; } .print-page { margin-bottom: 0; } }
  </style>
</head>
<body>
  ${page1Html}
  ${page2Html}
  ${page3Html}
  <script>window.onload = function() { setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;
}

export function openPrintWindow(
  result: PenaltyResult,
  info: PrintPassengerInfo,
  authority: PrintAuthoritySettings
): boolean {
  const html = buildViolationPrintHtml(result, info, authority);
  const win = window.open('', '_blank', 'width=900,height=950');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
