/**
 * Deterministic RFC-5545 .ics calendar file generator for court hearings
 * and statutory limitation / default-bail reminders (100% offline).
 */
function escIcs(val: string): string {
  return (val || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '').slice(0, 8);
}

export function downloadIcsReminder(opts: {
  uid: string;
  title: string;
  dateIso: string; // YYYY-MM-DD
  location?: string;
  description?: string;
}): void {
  const dt = toIcsDate(opts.dateIso);
  if (dt.length !== 8) return;

  // All-day event on court hearing date with morning 08:30 AM reminder alarm (-P0DT-8H30M? No: 15h30m before midnight -> -PT15H30M triggers 8:30 AM day before, -PT30M or +PT8H30M. Use 10:00 AM–11:00 AM IST local floating time for reliable mobile alarms!)
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NyayPatra//District Court Docket//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escIcs(opts.uid)}@nyaypatra.local`,
    `DTSTAMP:${dt}T040000Z`,
    `DTSTART:${dt}T100000`,
    `DTEND:${dt}T110000`,
    `SUMMARY:${escIcs(opts.title)}`,
    opts.location ? `LOCATION:${escIcs(opts.location)}` : '',
    opts.description ? `DESCRIPTION:${escIcs(opts.description)}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-PT90M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escIcs(opts.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${opts.uid.replace(/[^a-zA-Z0-9_-]/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
