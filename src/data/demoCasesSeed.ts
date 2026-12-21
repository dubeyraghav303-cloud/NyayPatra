import type { NewCaseInput } from '../types/models';

function isoOffsetDays(offsetDays: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

export function buildDemoCasesSeed(): NewCaseInput[] {
  return [
    {
      case_number: 'RCT/1482/2025',
      court_name_en: 'Court of Judicial Magistrate First Class (JMFC), Indore',
      court_name_hi: 'न्यायालय प्रथम श्रेणी न्यायिक मजिस्ट्रेट, इंदौर',
      petitioner_en: 'State of Madhya Pradesh (P.S. Vijay Nagar)',
      petitioner_hi: 'मध्यप्रदेश शासन (थाना विजय नगर)',
      respondent_en: 'Rakesh Sharma s/o Mohanlal Sharma',
      respondent_hi: 'राकेश शर्मा पिता मोहनलाल शर्मा',
      act_section: 'BNS 115(2), 296, 351(2) (Old IPC 323, 294, 506)',
      case_stage: 'Prosecution Evidence (PW-2 Cross)',
      next_hearing_date: isoOffsetDays(0),
      previous_hearing_date: isoOffsetDays(-18),
      client_phone: '919826011223',
      notes:
        '- PW-1 examination completed on last date.\n- Client informed to remain present by 10:45 AM; keep Haziri Maafi ready if delayed.\n- Certified copy of MLC report already on record.',
      status: 'active',
    },
    {
      case_number: 'ST/319/2025',
      court_name_en: 'District & Sessions Court, Bhopal',
      court_name_hi: 'जिला एवं सत्र न्यायालय, भोपाल',
      petitioner_en: 'State of Madhya Pradesh (P.S. Habibganj)',
      petitioner_hi: 'मध्यप्रदेश शासन (थाना हबीबगंज)',
      respondent_en: 'Vikram Singh Thakur & 2 Ors.',
      respondent_hi: 'विक्रम सिंह ठाकुर एवं 2 अन्य',
      act_section: 'BNS 318(4), 316(2), 61(2) (Old IPC 420, 406, 120B)',
      case_stage: 'Arguments on Charge',
      next_hearing_date: isoOffsetDays(0),
      previous_hearing_date: isoOffsetDays(-14),
      client_phone: '919425022334',
      notes:
        '- Written synopsis on discharge under Sec. 250 BNSS drafted.\n- Bank statement annexures compiled for Fehrist filing.',
      status: 'active',
    },
    {
      case_number: 'MISC.CRL/804/2025',
      court_name_en: 'Court of Chief Judicial Magistrate (CJM), Lucknow',
      court_name_hi: 'न्यायालय मुख्य न्यायिक मजिस्ट्रेट, लखनऊ',
      petitioner_en: 'Smt. Sunita Verma w/o Pradeep Verma',
      petitioner_hi: 'श्रीमती सुनीता वर्मा पत्नी प्रदीप वर्मा',
      respondent_en: 'Pradeep Verma s/o Ramprakash Verma',
      respondent_hi: 'प्रदीप वर्मा पिता रामप्रकाश वर्मा',
      act_section: 'BNSS 144 (Old CrPC 125) — Maintenance',
      case_stage: 'Interim Maintenance Order',
      next_hearing_date: isoOffsetDays(1),
      previous_hearing_date: isoOffsetDays(-21),
      client_phone: '919415033445',
      notes:
        '- Income affidavit in terms of Rajnesh v. Neha filed by both sides.\n- Prepare Nakal Arji immediately after pronouncement of interim order.',
      status: 'active',
    },
    {
      case_number: 'CS/612/2024',
      court_name_en: 'Court of Civil Judge (Junior Division), Varanasi',
      court_name_hi: 'न्यायालय सिविल न्यायाधीश (कनिष्ठ खण्ड), वाराणसी',
      petitioner_en: 'Harishankar Tiwari s/o Late Kedarnath Tiwari',
      petitioner_hi: 'हरिशंकर तिवारी पिता स्व. केदारनाथ तिवारी',
      respondent_en: 'M/s Kashi Builders & Anr.',
      respondent_hi: 'मेसर्स काशी बिल्डर्स एवं अन्य',
      act_section: 'CPC Order 39 Rule 1 & 2 — Permanent Injunction',
      case_stage: 'Defendant Evidence / Cross',
      next_hearing_date: isoOffsetDays(1),
      previous_hearing_date: isoOffsetDays(-25),
      client_phone: '919839044556',
      notes:
        '- Opposite counsel sought two consecutive adjournments.\n- Keep CPC Order 17 Rule 1 objection note ready for tomorrow.',
      status: 'active',
    },
    {
      case_number: 'BA/1109/2025',
      court_name_en: 'Court of Additional District & Sessions Judge (ADJ-IV), Prayagraj',
      court_name_hi: 'न्यायालय अपर जिला एवं सत्र न्यायाधीश (चतुर्थ), प्रयागराज',
      petitioner_en: 'Ankit Yadav s/o Suresh Yadav',
      petitioner_hi: 'अंकित यादव पिता सुरेश यादव',
      respondent_en: 'State of Uttar Pradesh (P.S. Civil Lines)',
      respondent_hi: 'उत्तर प्रदेश राज्य (थाना सिविल लाइन्स)',
      act_section: 'BNSS 482 (Old CrPC 438) r/w BNS 85',
      case_stage: 'Final Hearing on Anticipatory Bail',
      next_hearing_date: isoOffsetDays(4),
      previous_hearing_date: isoOffsetDays(-7),
      client_phone: '919935055667',
      notes:
        '- Case diary summoned from P.S. Civil Lines.\n- Interim protection extended till next date.',
      status: 'active',
    },
    {
      case_number: 'NI/274/2023',
      court_name_en: 'Court of Judicial Magistrate First Class, Gwalior',
      court_name_hi: 'न्यायालय प्रथम श्रेणी न्यायिक मजिस्ट्रेट, ग्वालियर',
      petitioner_en: 'Gwalior Agro Traders (Prop. Mahesh Gupta)',
      petitioner_hi: 'ग्वालियर एग्रो ट्रेडर्स (प्रो. महेश गुप्ता)',
      respondent_en: 'Devendra Kushwah',
      respondent_hi: 'देवेन्द्र कुशवाह',
      act_section: 'Negotiable Instruments Act Sec. 138',
      case_stage: 'Compounded / Lok Adalat Award',
      next_hearing_date: isoOffsetDays(-12),
      previous_hearing_date: isoOffsetDays(-40),
      client_phone: '919827066778',
      notes:
        '- Matter settled for ₹2,40,000 before National Lok Adalat.\n- Certified copy of award handed over to client.',
      status: 'disposed',
    },
  ];
}
