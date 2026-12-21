export type AppLanguage = 'en' | 'hi';

export type CaseStatus = 'active' | 'disposed';

export type NavSection =
  | 'diary'
  | 'add_case'
  | 'ecourts'
  | 'dilemma'
  | 'converter'
  | 'studio'
  | 'calculators'
  | 'fees'
  | 'settings';

export interface AdvocateProfile {
  id: number;
  full_name_en: string;
  full_name_hi: string;
  bar_council_no: string;
  chamber_address_en: string;
  chamber_address_hi: string;
  phone: string;
  pin_hash: string;
}

export interface CaseRecord {
  id: number;
  case_number: string;
  court_name_en: string;
  court_name_hi: string;
  petitioner_en: string;
  petitioner_hi: string;
  respondent_en: string;
  respondent_hi: string;
  act_section: string;
  case_stage: string;
  next_hearing_date: string; // ISO YYYY-MM-DD
  previous_hearing_date: string; // ISO YYYY-MM-DD or ''
  client_phone: string;
  notes: string;
  status: CaseStatus;
  created_at: string;
  updated_at: string;
}

export type NewCaseInput = Omit<CaseRecord, 'id' | 'created_at' | 'updated_at'>;

export interface StatuteMapping {
  id?: number;
  old_act: 'IPC' | 'CrPC';
  old_section: string;
  new_act: 'BNS' | 'BNSS';
  new_section: string;
  title_en: string;
  title_hi: string;
  bailable: 'Bailable' | 'Non-Bailable' | 'Procedural' | 'Depends on Offence';
  cognizable: 'Cognizable' | 'Non-Cognizable' | 'Procedural' | 'Depends on Offence';
  triable_by: string;
  summary_en: string;
  summary_hi: string;
}

export type FormTemplateId =
  | 'vakalatnama'
  | 'nakal_arji'
  | 'fehrist'
  | 'haziri_maafi'
  | 'adjournment'
  | 'bail_application'
  | 'sec_63_bsa';

export interface FormStudioBridgeState {
  templateId?: FormTemplateId;
  caseId?: number;
  sourceContext?: string;
}
