export type AppLanguage = 'en' | 'hi';

export type CaseStatus = 'active' | 'disposed' | 'reserved' | 'sine_die';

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

export type BoardStatus = 'waiting' | 'pass_over' | 'called' | 'done';

export interface ZimniEntry {
  id: string;
  date: string; // ISO YYYY-MM-DD
  stage: string;
  order_summary: string;
  next_action: string;
  created_at: string;
}

export interface CaseExhibit {
  id: string;
  mark: string; // e.g., Ex. P-1, Ex. D-2
  description: string;
  filed_date: string;
  party: 'petitioner' | 'respondent';
  witness_name?: string;
  status?: 'admitted' | 'objected' | 'pending';
}

export interface CaseErrand {
  id: string;
  case_id: number;
  case_number: string;
  title: string;
  category: 'talwana' | 'nakal' | 'stamp' | 'filing' | 'other';
  due_date: string; // ISO YYYY-MM-DD
  assigned_to: string;
  service_mode?: 'ordinary' | 'regd_ad' | 'dasti' | 'electronic';
  status: 'pending' | 'done';
  created_at: string;
}

export interface CaseDocumentMeta {
  id: string;
  case_id: number;
  title: string;
  doc_type: 'fir' | 'order_sheet' | 'bail_order' | 'vakalatnama' | 'receipt' | 'evidence' | 'other';
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  added_at: string;
}

export interface ConflictMatch {
  case_id: number;
  case_number: string;
  matched_name: string;
  matched_role: 'petitioner' | 'respondent';
  status: CaseStatus;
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
  item_number?: string;
  board_status?: BoardStatus;
  opposing_counsel_name?: string;
  opposing_counsel_phone?: string;
  representing_side?: 'petitioner' | 'respondent';
  cnr_number?: string;
  assigned_junior?: string;
  fir_number?: string;
  police_station?: string;
  zimni_history?: ZimniEntry[];
  exhibits?: CaseExhibit[];
  argument_notes?: string;
  created_at: string;
  updated_at: string;
}

export type NewCaseInput = Omit<CaseRecord, 'id' | 'created_at' | 'updated_at'>;

export interface StatuteMapping {
  id?: number;
  old_act: 'IPC' | 'CrPC' | 'IEA';
  old_section: string;
  new_act: 'BNS' | 'BNSS' | 'BSA';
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
  | 'sec_63_bsa'
  | 'ni_138_notice'
  | 'maintenance_144'
  | 'razinama'
  | 'talwana_memo';

export interface FormStudioBridgeState {
  templateId?: FormTemplateId;
  caseId?: number;
  sourceContext?: string;
  prefillHash?: string;
  prefillRecordDescription?: string;
  prefillChequeDate?: string;
  prefillReturnMemoDate?: string;
  prefillUrgent?: boolean;
}
