import type { AdvocateProfile, AppLanguage, CaseRecord } from '../types/models';

export function getTodayIso(): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

export function getTomorrowIso(): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function formatHearingDate(isoDate: string, lang: AppLanguage): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function buildClientUpdateMessage(
  item: CaseRecord,
  profile: AdvocateProfile,
  lang: AppLanguage,
): string {
  const formattedDate = formatHearingDate(item.next_hearing_date, lang);
  if (lang === 'hi') {
    return [
      'नमस्कार,',
      `आपके प्रकरण क्र. *${item.case_number}* (${item.court_name_hi || item.court_name_en}) की अगली सुनवाई दिनांक *${formattedDate}* नियत की गई है।`,
      `वर्तमान चरण: ${item.case_stage || 'नियमित पेशी'}`,
      `कृपया समय पर संपर्क / उपस्थित रहें।`,
      `— ${profile.full_name_hi || profile.full_name_en} (${profile.phone})`,
    ].join('\n');
  }

  return [
    'Namaste,',
    `Update for Case No. *${item.case_number}* before *${item.court_name_en || item.court_name_hi}*:`,
    `Next Hearing Date (Agli Tarikh): *${formattedDate}*`,
    `Current Stage: ${item.case_stage || 'Regular Hearing'}`,
    'Kindly stay in touch with our office prior to the hearing date.',
    `— ${profile.full_name_en || profile.full_name_hi} (${profile.phone})`,
  ].join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
