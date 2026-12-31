import React from 'react';
import type { CourtFormFieldValues } from '../registry';
import { formatHearingDate, getTodayIso } from '../../utils/whatsapp';

export interface MpCourtExtraFields {
  policeStation: string;
  crimeNo: string;
  arrestDate: string;
  jailName: string;
  bailSection: '480 (मजिस्ट्रेट न्यायालय)' | '483 (सत्र न्यायालय)' | '482 (अग्रिम जमानत)';
  absenceReason: string;
  adjournmentReason: string;
  adjournmentLaw: 'आदेश 17 नियम 1 सहपठित धारा 151 व्य.प्र.सं., 1908 (CPC)' | 'धारा 346 भारतीय नागरिक सुरक्षा संहिता, 2023 (BNSS)';
  clientSide: 'वादी / परिवादी / आवेदक' | 'प्रतिवादी / अभियुक्त / अनावेदक';
  filingPlace: string;
  // Section 63 BSA fields
  deviceDescription: string;
  recordDescription: string;
  sha256Hash: string;
  deponentName: string;
  expertName: string;
  // Sec. 138 NI Act fields
  chequeNo: string;
  chequeDate: string;
  chequeAmount: string;
  chequeBank: string;
  returnMemoDate: string;
  dishonourReason: string;
  noticeeAddress: string;
  dispatchMode: 'पंजीकृत डाक ए.डी. (Regd. AD)' | 'स्पीड पोस्ट (Speed Post)';
  // Sec. 144 BNSS Maintenance fields
  monthlyMaintenance: string;
  dependentsDetail: string;
  marriageDate: string;
  separationDate: string;
  respondentIncome: string;
  // Razinama fields
  compromiseTerms: string;
  // Talwana fields
  talwanaRecipients: string;
  processFeeAmount: string;
  serviceMode: 'साधारण समन' | 'पंजीकृत डाक ए.डी.' | 'दस्ती तामीली';
}

export const DEFAULT_MP_EXTRA_FIELDS: MpCourtExtraFields = {
  policeStation: 'विजय नगर',
  crimeNo: '',
  arrestDate: '',
  jailName: 'केंद्रीय जेल, इंदौर',
  bailSection: '480 (मजिस्ट्रेट न्यायालय)',
  absenceReason: 'अचानक अत्यधिक अस्वस्थ हो जाने के कारण',
  adjournmentReason: 'प्रार्थी के मुख्य अधिवक्ता के अचानक अस्वस्थ हो जाने तथा आवश्यक दस्तावेज़ संकलन हेतु',
  adjournmentLaw: 'आदेश 17 नियम 1 सहपठित धारा 151 व्य.प्र.सं., 1908 (CPC)',
  clientSide: 'प्रतिवादी / अभियुक्त / अनावेदक',
  filingPlace: 'इंदौर (मध्य प्रदेश)',
  deviceDescription: 'Smartphone / Computer (IMEI: ____________)',
  recordDescription: 'WhatsApp चैट प्रिंटआउट / ऑडियो-वीडियो अभिलेख (PDF / MP4)',
  sha256Hash: '',
  deponentName: '',
  expertName: '',
  chequeNo: '',
  chequeDate: '',
  chequeAmount: '',
  chequeBank: 'स्टेट बैंक ऑफ इंडिया',
  returnMemoDate: '',
  dishonourReason: 'अपर्याप्त धनराशि (Insufficient Funds)',
  noticeeAddress: '',
  dispatchMode: 'पंजीकृत डाक ए.डी. (Regd. AD)',
  monthlyMaintenance: '15,000',
  dependentsDetail: 'प्रार्थिनी पत्नी एवं अवयस्क संतान',
  marriageDate: '',
  separationDate: '',
  respondentIncome: '',
  compromiseTerms: 'दोनों पक्षकारों के मध्य आपसी सहमति एवं सामाजिक मध्यस्थता से बिना किसी दबाव या प्रलोभन के सौहार्दपूर्ण समझौता हो गया है।',
  talwanaRecipients: 'प्रतिवादी / साक्षी क्र. 1 व 2 (पता संलग्न)',
  processFeeAmount: '50',
  serviceMode: 'साधारण समन',
};

function cleanAdvocateName(raw: string): string {
  return (raw || '')
    .replace(/\s*\(Restored\)\s*/gi, '')
    .replace(/^(?:Adv\.?|अधिवक्ता)\s+/i, '')
    .trim();
}

interface VerifiedFormProps {
  fields: CourtFormFieldValues;
  extra: MpCourtExtraFields;
  includeAdvocateFooter: boolean;
  previewLang?: 'hi' | 'en';
}

/**
 * 1. Authentic Madhya Pradesh District Court Vakalatnama (Rule 4(1) Advocates Act, 1961)
 */
export const VakalatnamaVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const court = fields.courtNameHi || fields.courtNameEn || '....................................';
  const petitioner = fields.petitionerHi || fields.petitionerEn || '....................................';
  const respondent = fields.respondentHi || fields.respondentEn || '....................................';
  const advocate = cleanAdvocateName(fields.advocateNameHi || fields.advocateNameEn) || '....................................';
  const chamber = fields.chamberAddressHi || fields.chamberAddressEn || '';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');
  const clientName =
    extra.clientSide.startsWith('वादी') ? petitioner : respondent;

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[10.5px] leading-[1.6] text-[#141413]">
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2 border-b border-[#141413] pb-2">
          <div className="flex-1 text-center">
            <h2 className="text-[19px] font-bold tracking-wide">वकालतनामा</h2>
            <div className="text-[9.5px] text-[#3A3A36]">
              (अधिवक्ता अधिनियम, 1961 के अंतर्गत विहित नियमों का नियम 4(1) — म.प्र. जिला न्यायालय)
            </div>
          </div>
          <div className="shrink-0 border border-dashed border-[#6E6E68] px-2 py-1.5 text-center text-[8.5px] leading-tight text-[#575752]">
            म.प्र. अधिवक्ता
            <br />
            कल्याण निधि स्टाम्प
          </div>
        </div>

        <div className="space-y-1">
          <div>
            <span className="font-semibold">न्यायालय श्रीमान्: </span>
            <span className="font-bold">{court}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>
              <span className="font-semibold">प्रकरण क्रमांक: </span>
              <span className="font-bold tabular-nums-strict">{fields.caseNumber || '_____ / 2026'}</span>
            </span>
            {fields.actSection && (
              <span>
                <span className="font-semibold">अंतर्गत धारा: </span>
                <span>{fields.actSection}</span>
              </span>
            )}
          </div>
        </div>

        <div className="border-y border-[#D1D1CA] py-1.5 text-center">
          <div className="font-semibold">{petitioner} <span className="font-normal text-[#575752]">— वादी / परिवादी / अपीलार्थी</span></div>
          <div className="my-0.5 text-[10px] font-bold">विरुद्ध</div>
          <div className="font-semibold">{respondent} <span className="font-normal text-[#575752]">— प्रतिवादी / अभियुक्त / अनावेदक</span></div>
        </div>

        <p className="text-justify">
          मैं / हम <strong>{clientName}</strong>, जो कि उपरोक्त प्रकरण में <strong>{extra.clientSide}</strong> हूँ / हैं, एतद्द्वारा नीचे हस्ताक्षर करने वाले अधिवक्ता <strong>{advocate}</strong> (पंजीयन क्र. <strong className="tabular-nums-strict">{fields.barCouncilNo}</strong>) को नियुक्त करता हूँ / करते हैं एवं अपनी ओर से निम्नलिखित कार्यों हेतु प्राधिकृत करता हूँ / करते हैं:
        </p>

        <ol className="list-decimal space-y-1 pl-4 text-justify text-[10px]">
          <li>इस न्यायालय अथवा किसी अन्य न्यायालय में, जहाँ इस प्रकरण का विचारण, सुनवाई, अपील, पुनरीक्षण (Revision) अथवा निष्पादन (Execution) कार्यवाही हो, उपस्थित होने, कार्य करने तथा अभिवचन (Plead) करने के लिए।</li>
          <li>प्रकरण के समस्त प्रक्रमों पर अभिवचन, आवेदन-पत्र, प्रतिउत्तर, शपथ-पत्र, अपील या अन्य आवश्यक दस्तावेज तैयार करने, हस्ताक्षर करने, सत्यापित करने एवं प्रस्तुत करने के लिए।</li>
          <li>पुनर्स्थापन (Restoration), एकपक्षीय आदेश निरस्त कराने, संशोधन, पुनर्विलोपन (Review) तथा प्रमाणित प्रतिलिपि (नकल) प्राप्त करने हेतु आवेदन प्रस्तुत करने के लिए।</li>
          <li>दस्तावेज प्रस्तुत करने, वापस लेने तथा विरोधी पक्ष के दस्तावेजों को स्वीकार या अस्वीकार करने के लिए।</li>
          <li>न्यायालय में राशि जमा करने, चेक/रकम प्राप्त करने एवं उसकी विधिवत रसीद देने तथा आवश्यकतानुसार किसी अन्य अधिवक्ता को सह-नियोजित करने के लिए।</li>
        </ol>

        <p className="text-justify text-[10px]">
          मैं / हम सहमत हूँ कि अधिवक्ता महोदय द्वारा इस प्रकरण में किए गए समस्त विधिक कार्य मेरे द्वारा स्वयं किए गए माने जाएंगे। नियत पेशी तिथियों पर मैं स्वयं उपस्थित रहूँगा। साक्ष्यस्वरूप आज दिनांक <strong className="tabular-nums-strict">{dateDisplay}</strong> को स्थान <strong>{extra.filingPlace}</strong> में यह वकालतनामा निष्पादित किया।
        </p>
      </div>

      {/* Authentic Side-by-Side Signature Table */}
      <table className="mt-4 w-full border-collapse border border-[#141413] text-[10px]">
        <thead>
          <tr className="border-b border-[#141413] bg-[#F7F7F5] text-center font-semibold">
            <th className="w-1/2 border-r border-[#141413] py-1">पक्षकार (मुवक्किल) के हस्ताक्षर</th>
            <th className="w-1/2 py-1">स्वीकृति एवं अधिवक्ता के हस्ताक्षर</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border-r border-[#141413] p-2 align-top space-y-1">
              <div className="h-7" />
              <div><strong>नाम:</strong> {clientName}</div>
              <div><strong>दिनांक:</strong> <span className="tabular-nums-strict">{dateDisplay}</span></div>
            </td>
            <td className="p-2 align-top space-y-0.5">
              <div className="h-7" />
              {includeAdvocateFooter ? (
                <>
                  <div className="font-bold">{advocate}</div>
                  <div className="tabular-nums-strict">पंजीयन क्र.: {fields.barCouncilNo}</div>
                  <div className="text-[9px] text-[#575752]">{chamber}</div>
                  <div className="text-[9px] tabular-nums-strict">मो.: {fields.advocatePhone}</div>
                </>
              ) : (
                <div className="text-right font-semibold">हस्ताक्षर अधिवक्ता</div>
              )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

/**
 * 2. Authentic MP District Court Haziri Maafi (Sec. 355 BNSS / Old Sec. 317 CrPC)
 */
export const HaziriMaafiVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const court = fields.courtNameHi || fields.courtNameEn || '....................................';
  const petitioner = fields.petitionerHi || fields.petitionerEn || 'मध्यप्रदेश शासन';
  const respondent = fields.respondentHi || fields.respondentEn || '....................................';
  const advocate = fields.advocateNameHi || fields.advocateNameEn || '';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[11px] leading-[1.7] text-[#141413]">
      <div className="space-y-3">
        <div className="border-b border-[#141413] pb-2 text-center">
          <div className="text-[12px] font-bold">समक्ष: {court}</div>
          <div className="mt-1 flex flex-wrap justify-center gap-x-5 text-[10.5px]">
            <span><strong>फौजदारी प्रकरण क्र.:</strong> <span className="tabular-nums-strict">{fields.caseNumber || '_____ / 2026'}</span></span>
            {extra.crimeNo && <span><strong>अपराध क्र.:</strong> <span className="tabular-nums-strict">{extra.crimeNo}</span></span>}
            <span><strong>थाना:</strong> {extra.policeStation}</span>
          </div>
          {fields.actSection && (
            <div className="mt-0.5 text-[10.5px]"><strong>अंतर्गत धारा:</strong> {fields.actSection}</div>
          )}
        </div>

        <div className="text-center font-semibold">
          <div>{petitioner} <span className="font-normal">... अभियोजन</span></div>
          <div className="my-0.5 text-[10px]">बनाम</div>
          <div>{respondent} <span className="font-normal">... अभियुक्त</span></div>
        </div>

        <div className="border-y border-[#141413] py-1.5 text-center text-[11.5px] font-bold">
          आवेदन-पत्र अंतर्गत धारा 355 भारतीय नागरिक सुरक्षा संहिता, 2023 (पूर्व धारा 317 दं.प्र.सं.) बाबत व्यक्तिगत उपस्थिति से छूट (हाजिरी माफी)
        </div>

        <div className="font-semibold">माननीय महोदय,</div>
        <p>निवेदक / अभियुक्त की ओर से निम्नलिखित निवेदन सादर प्रस्तुत है:-</p>

        <ol className="list-decimal space-y-2 pl-5 text-justify">
          <li>यह कि उपरोक्त प्रकरण में आज दिनांक <strong className="tabular-nums-strict">{dateDisplay}</strong> को पेशी / सुनवाई नियत है।</li>
          <li>यह कि अभियुक्त <strong>{extra.absenceReason}</strong> आज माननीय न्यायालय के समक्ष व्यक्तिगत रूप से उपस्थित होने में असमर्थ है।</li>
          <li>यह कि अभियुक्त की अनुपस्थिति किसी दुराशय या स्वेच्छा से नहीं, बल्कि वास्तविक एवं अपरिहार्य कारणों से है।</li>
          <li>यह कि आज न्यायालयीन कार्यवाही के दौरान अभियुक्त की ओर से उसके अधिवक्ता उपस्थित हैं तथा अभियुक्त की पहचान विवादित नहीं है एवं कार्यवाही जारी रहने पर कोई आपत्ति नहीं है।</li>
          <li>यह कि अभियुक्त आगामी प्रत्येक नियत पेशी दिनांक पर माननीय न्यायालय के समक्ष व्यक्तिगत रूप से उपस्थित रहेगा।</li>
        </ol>

        <div className="pt-1">
          <div className="font-bold">प्रार्थना</div>
          <p className="text-justify">
            अतः श्रीमान् से विनम्र प्रार्थना है कि अभियुक्त की आज दिनांक <strong className="tabular-nums-strict">{dateDisplay}</strong> की व्यक्तिगत उपस्थिति से छूट (हाजिरी माफी) प्रदान कर उसके अधिवक्ता के माध्यम से उपस्थिति दर्ज करने की कृपा करें।
          </p>
        </div>
      </div>

      <div className="mt-6 flex items-end justify-between border-t border-[#D1D1CA] pt-3 text-[10.5px]">
        <div className="space-y-1">
          <div><strong>दिनांक:</strong> <span className="tabular-nums-strict">{dateDisplay}</span></div>
          <div><strong>स्थान:</strong> {extra.filingPlace}</div>
        </div>
        <div className="text-right">
          <div className="font-semibold">निवेदक / अभियुक्त द्वारा अधिवक्ता</div>
          {includeAdvocateFooter && (
            <div className="mt-1 text-[10px] text-[#3A3A36]">
              <div className="font-bold text-[#141413]">{advocate}</div>
              <div className="tabular-nums-strict">पंजीयन क्र.: {fields.barCouncilNo}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * 3. Authentic MP District Court Adjournment Application (Order 17 Rule 1 CPC / Sec. 346 BNSS)
 */
export const AdjournmentVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const court = fields.courtNameHi || fields.courtNameEn || '....................................';
  const petitioner = fields.petitionerHi || fields.petitionerEn || '....................................';
  const respondent = fields.respondentHi || fields.respondentEn || '....................................';
  const advocate = fields.advocateNameHi || fields.advocateNameEn || '';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[11px] leading-[1.7] text-[#141413]">
      <div className="space-y-3">
        <div className="border-b border-[#141413] pb-2 text-center">
          <div className="text-[12px] font-bold">न्यायालय श्रीमान् {court}</div>
          <div className="mt-1 text-[10.5px]">
            <strong>प्रकरण क्रमांक:</strong> <span className="tabular-nums-strict">{fields.caseNumber || '_____ / 2026'}</span>
            {fields.actSection ? ` | धारा: ${fields.actSection}` : ''}
          </div>
        </div>

        <div className="text-center font-semibold">
          <div>{petitioner} <span className="font-normal">... वादी / आवेदक</span></div>
          <div className="my-0.5 text-[10px]">बनाम</div>
          <div>{respondent} <span className="font-normal">... प्रतिवादी / अनावेदक</span></div>
        </div>

        <div className="border-y border-[#141413] py-1.5 text-center">
          <div className="text-[11px] font-bold">अंतर्गत {extra.adjournmentLaw}</div>
          <div className="text-[10.5px] font-semibold">
            विषय: प्रकरण की आज की कार्यवाही स्थगित कर अन्य आगामी तिथि नियत करने बाबत स्थगन प्रार्थना-पत्र।
          </div>
        </div>

        <div className="font-semibold">माननीय महोदय,</div>
        <p>प्रार्थी ({extra.clientSide}) की ओर से निम्नलिखित आधारों पर यह स्थगन प्रार्थना-पत्र सादर प्रस्तुत है:-</p>

        <ol className="list-decimal space-y-2 pl-5 text-justify">
          <li>यह कि उपरोक्त प्रकरण माननीय न्यायालय में आज दिनांक <strong className="tabular-nums-strict">{dateDisplay}</strong> को सुनवाई हेतु नियत है।</li>
          <li>यह कि <strong>{extra.adjournmentReason}</strong> आज न्यायालय में बहस / साक्ष्य प्रस्तुत करने में असमर्थता है।</li>
          <li>यह कि उक्त स्थगन की माँग किसी विलंब या दुर्भावना से नहीं, बल्कि पूर्णतः सद्भावपूर्ण एवं अपरिहार्य परिस्थितियोंवश है।</li>
          <li>यह कि यदि आज की कार्यवाही स्थगित कर आगामी उचित अवसर प्रदान नहीं किया गया, तो प्रार्थी को अपूरणीय क्षति होगी।</li>
        </ol>

        <div className="pt-1">
          <div className="font-bold">प्रार्थना</div>
          <p className="text-justify">
            अतः श्रीमान् से विनम्र निवेदन है कि न्यायहित में यह स्थगन प्रार्थना-पत्र स्वीकार करते हुए आज की कार्यवाही स्थगित कर आगामी उचित पेशी दिनांक नियत करने की कृपा करें।
          </p>
        </div>
      </div>

      <div className="mt-6 flex items-end justify-between border-t border-[#D1D1CA] pt-3 text-[10.5px]">
        <div className="space-y-1">
          <div><strong>दिनांक:</strong> <span className="tabular-nums-strict">{dateDisplay}</span></div>
          <div><strong>स्थान:</strong> {extra.filingPlace}</div>
        </div>
        <div className="text-right">
          <div className="font-semibold">प्रार्थी द्वारा अधिवक्ता</div>
          {includeAdvocateFooter && (
            <div className="mt-1 text-[10px] text-[#3A3A36]">
              <div className="font-bold text-[#141413]">{advocate}</div>
              <div className="tabular-nums-strict">पंजीयन क्र.: {fields.barCouncilNo}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * 4. Authentic MP District Court Regular / Anticipatory Bail Application (Sec. 480 / 482 / 483 BNSS)
 */
export const BailApplicationVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const court = fields.courtNameHi || fields.courtNameEn || 'जिला एवं सत्र न्यायालय, मध्य प्रदेश';
  const accused = fields.respondentHi || fields.respondentEn || '....................................';
  const stateSide = fields.petitionerHi || fields.petitionerEn || 'मध्यप्रदेश शासन';
  const advocate = fields.advocateNameHi || fields.advocateNameEn || '';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[10.5px] leading-[1.62] text-[#141413]">
      <div className="space-y-2.5">
        <div className="border-b border-[#141413] pb-2 text-center">
          <div className="text-[12px] font-bold">न्यायालय श्रीमान् {court}</div>
          <div className="mt-0.5 text-[10.5px]">
            <strong>जमानत आवेदन क्रमांक:</strong> <span className="tabular-nums-strict">{fields.caseNumber || '_____ / 2026'}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 border-b border-[#D1D1CA] pb-2 text-[10.5px]">
          <div>
            <strong>प्रार्थी / आवेदक:</strong> {accused}
            {extra.bailSection !== '482 (अग्रिम जमानत)' && (
              <span className="text-[#575752]"> (संप्रति न्यायिक अभिरक्षा — {extra.jailName})</span>
            )}
          </div>
          <div className="text-center font-bold">बनाम</div>
          <div>
            <strong>अनावेदक:</strong> {stateSide} (द्वारा थाना प्रभारी, थाना {extra.policeStation})
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-2 rounded border border-[#D1D1CA] bg-[#F7F7F5] px-3 py-1.5 text-[10px]">
          <span><strong>अपराध क्र.:</strong> <span className="tabular-nums-strict">{extra.crimeNo || '___ / 2026'}</span></span>
          <span><strong>थाना:</strong> {extra.policeStation}</span>
          <span><strong>धाराएँ:</strong> {fields.actSection || '___ BNS'}</span>
          {extra.arrestDate && <span><strong>निरुद्ध दिनांक:</strong> <span className="tabular-nums-strict">{formatHearingDate(extra.arrestDate, 'hi')}</span></span>}
        </div>

        <div className="border-y border-[#141413] py-1.5 text-center text-[11px] font-bold">
          भारतीय नागरिक सुरक्षा संहिता, 2023 की धारा {extra.bailSection} के अंतर्गत जमानत हेतु प्रार्थना-पत्र
        </div>

        <div className="font-semibold">माननीय महोदय,</div>
        <ol className="list-decimal space-y-1.5 pl-5 text-justify text-[10px]">
          <li>यह कि प्रार्थी पूर्णतः निर्दोष है एवं उसे उक्त प्रकरण में झूठा फंसाया गया है।</li>
          <li>यह कि प्रार्थी के विरुद्ध प्रथम दृष्टया कथित अपराध के आवश्यक तत्व प्रमाणित नहीं होते हैं तथा प्रथम सूचना रिपोर्ट संदेहास्पद है।</li>
          <li>यह कि प्रार्थी का कोई पूर्व आपराधिक इतिहास (Criminal Antecedents) नहीं है एवं वह समाज का प्रतिष्ठित व शांतिप्रिय नागरिक है।</li>
          <li>यह कि प्रकरण के विचारण (Trial) में पर्याप्त समय लगने की संभावना है तथा प्रार्थी को अनिश्चितकाल तक निरुद्ध रखना न्यायसंगत नहीं होगा।</li>
          <li>यह कि प्रार्थी मध्यप्रदेश का स्थायी निवासी है, उसके फरार होने या अभियोजन साक्ष्य प्रभावित करने की कोई संभावना नहीं है।</li>
          <li>यह कि प्रार्थी माननीय न्यायालय द्वारा अधिरोपित समस्त जमानत शर्तों का पालन करने तथा सक्षम प्रतिभूति (Solvent Surety) प्रस्तुत करने हेतु तत्पर है।</li>
        </ol>

        <div>
          <div className="font-bold">प्रार्थना</div>
          <p className="text-justify text-[10px]">
            अतः माननीय न्यायालय से करबद्ध विनम्र निवेदन है कि प्रार्थी का यह जमानत आवेदन स्वीकार कर उसे जमानत पर रिहा करने का आदेश पारित करने की कृपा करें।
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-[#D1D1CA] pt-2.5 text-[10px]">
        <div className="space-y-0.5">
          <div><strong>दिनांक:</strong> <span className="tabular-nums-strict">{dateDisplay}</span></div>
          <div><strong>स्थान:</strong> {extra.filingPlace}</div>
          <div className="text-[9px] text-[#575752]">(संलग्न: पैरोकार शपथपत्र एवं वकालतनामा)</div>
        </div>
        <div className="text-right">
          <div className="font-semibold">प्रार्थी द्वारा अधिवक्ता</div>
          {includeAdvocateFooter && (
            <div className="mt-0.5 text-[9.5px] text-[#3A3A36]">
              <div className="font-bold text-[#141413]">{advocate}</div>
              <div className="tabular-nums-strict">पंजीयन क्र.: {fields.barCouncilNo}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * 5. Authentic Section 63(4)(c) Bharatiya Sakshya Adhiniyam, 2023 Schedule Certificate (Part A & Part B)
 */
export const Section63BsaVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
  previewLang = 'en',
}) => {
  const isHi = previewLang === 'hi';
  const court = isHi ? fields.courtNameHi || fields.courtNameEn || 'माननीय जिला न्यायालय' : fields.courtNameEn || fields.courtNameHi || 'Honourable District Court';
  const rawPet = fields.petitionerEn || fields.petitionerHi || '';
  const isStatePet = /\bstate of\b|\bshasan\b|राज्य|शासन/i.test(rawPet);
  const defaultDeponent = isStatePet
    ? (fields.respondentEn || fields.respondentHi || '________________')
    : (rawPet || fields.respondentEn || '________________');
  const deponent = extra.deponentName || defaultDeponent;
  const dateDisplay = formatHearingDate(getTodayIso(), isHi ? 'hi' : 'en');
  const cleanAdv = cleanAdvocateName(fields.advocateNameEn || fields.advocateNameHi);

  return (
    <div className={`${isHi ? 'lang-hi' : ''} flex flex-1 flex-col justify-between text-[10px] leading-[1.55] text-[#141413]`}>
      <div className="space-y-2.5">
        <div className="border-b border-[#141413] pb-2 text-center">
          <div className="text-[11px] font-bold uppercase tracking-wider">
            {isHi ? 'अनुसूची (THE SCHEDULE)' : 'THE SCHEDULE'}
          </div>
          <div className="text-[9.5px] text-[#575752]">
            {isHi
              ? '[देखें धारा 63(4)(ग) भारतीय साक्ष्य अधिनियम, 2023]'
              : '[See Section 63(4)(c) of the Bharatiya Sakshya Adhiniyam, 2023]'}
          </div>
          <div className="mt-1 text-[11px] font-bold">
            {isHi
              ? 'इलेक्ट्रॉनिक अभिलेख की ग्राह्यता हेतु प्रमाण-पत्र'
              : 'CERTIFICATE FOR ADMISSIBILITY OF ELECTRONIC RECORD'}
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-2 text-[10px]">
          <span><strong>{isHi ? 'न्यायालय:' : 'Court:'}</strong> {court}</span>
          <span><strong>{isHi ? 'प्रकरण क्र.:' : 'Case No.:'}</strong> <span className="tabular-nums-strict">{fields.caseNumber || '___'}</span></span>
        </div>

        {/* PART A */}
        <div className="border border-[#141413] p-2.5 space-y-1.5">
          <div className="border-b border-[#D1D1CA] pb-1 font-bold uppercase tracking-wide">
            {isHi
              ? 'भाग-क (PART A) — अभिलेख प्रस्तुत करने वाले पक्षकार / नियंत्रक का प्रमाण-पत्र'
              : 'PART A — Certificate by the Person in Lawful Control / Party Producing the Record'}
          </div>
          <p className="text-justify">
            {isHi
              ? <>मैं, <strong>{deponent}</strong>, सत्यनिष्ठा से प्रमाणित करता हूँ कि नीचे वर्णित इलेक्ट्रॉनिक अभिलेख मेरे विधिपूर्ण नियंत्रण वाले कंप्यूटर / संचार उपकरण से प्राप्त किया गया है:</>
              : <>I, <strong>{deponent}</strong>, do hereby solemnly affirm and sincerely state that the electronic record described below was produced from the computer / communication device under my lawful control:</>}
          </p>
          <div className="grid grid-cols-1 gap-1 bg-[#F7F7F5] p-2 border border-[#E4E4DF]">
            <div><strong>{isHi ? 'इलेक्ट्रॉनिक अभिलेख का विवरण:' : 'Description of Electronic Record:'}</strong> {extra.recordDescription}</div>
            <div><strong>{isHi ? 'उपकरण मॉडल / IMEI:' : 'Device Make / Model / IMEI:'}</strong> {extra.deviceDescription}</div>
            <div className="break-all tabular-nums-strict">
              <strong>{isHi ? 'SHA-256 हैश वैल्यू:' : 'SHA-256 Hash Value:'}</strong> {extra.sha256Hash || '________________________________________________'}
            </div>
          </div>
          <p className="text-justify">
            {isHi
              ? 'मैं धारा 63(2) BSA, 2023 के अंतर्गत प्रमाणित करता हूँ कि उक्त उपकरण नियमित रूप से कार्यरत था, उसमें कोई खराबी नहीं थी, और यह प्रति मूल इलेक्ट्रॉनिक अभिलेख का बिना किसी छेड़छाड़ के सत्य पुनरुत्पादन है।'
              : 'I further certify under Section 63(2) BSA, 2023 that the device was regularly used to store/process information during the relevant period, was operating properly without any malfunction affecting accuracy, and the output faithfully reproduces the original electronic information without tampering.'}
          </p>
          <div className="flex justify-between pt-2 text-[9.5px]">
            <span>{isHi ? 'स्थान:' : 'Place:'} {extra.filingPlace} | {isHi ? 'दिनांक:' : 'Date:'} <span className="tabular-nums-strict">{dateDisplay}</span></span>
            <span className="font-semibold">{isHi ? 'हस्ताक्षर प्रमाणकर्ता (भाग-क)' : 'Signature of Deponent (Part A)'}</span>
          </div>
        </div>

        {/* PART B */}
        <div className="border border-[#141413] p-2.5 space-y-1.5">
          <div className="border-b border-[#D1D1CA] pb-1 font-bold uppercase tracking-wide">
            {isHi
              ? 'भाग-ख (PART B) — तकनीकी विशेषज्ञ का प्रमाण-पत्र (जहाँ लागू हो)'
              : 'PART B — Certificate by the Technical Expert (Where Applicable)'}
          </div>
          <p className="text-justify">
            {isHi
              ? 'मैं प्रमाणित करता हूँ कि भाग-क में चिन्हित इलेक्ट्रॉनिक अभिलेख का परीक्षण मेटाडेटा सहित किया गया है और उपरोक्त SHA-256 हैश मान मूल फ़ाइल से मेल खाता है।'
              : 'I hereby certify that the electronic record identified in Part A has been examined / extracted preserving metadata integrity, and the cryptographic SHA-256 hash value above matches the produced output without unauthorized alteration.'}
          </p>
          <div className="flex justify-between pt-2 text-[9.5px]">
            <span>{isHi ? 'विशेषज्ञ का नाम व योग्यता:' : 'Expert Name & Qualification:'} <strong>{extra.expertName || '___________________'}</strong></span>
            <span className="font-semibold">{isHi ? 'हस्ताक्षर विशेषज्ञ (भाग-ख)' : 'Signature of Expert (Part B)'}</span>
          </div>
        </div>
      </div>

      {includeAdvocateFooter && (
        <div className="mt-3 flex items-end justify-between border-t border-[#D1D1CA] pt-2 text-[9.5px]">
          <span className="text-[#575752]">{isHi ? 'प्रकरण:' : 'Filed in'} {fields.caseNumber || 'Case File'}</span>
          <div className="text-right">
            <div className="font-semibold">{isHi ? `अधिवक्ता ${cleanAdv}` : `Adv. ${cleanAdv}`}</div>
            <div className="tabular-nums-strict text-[#575752]">{isHi ? 'बार क्र.:' : 'Bar No.:'} {fields.barCouncilNo}</div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * 8. Sec. 138 Negotiable Instruments Act Legal Demand Notice
 */
export const Ni138NoticeVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const client = fields.petitionerHi || fields.petitionerEn || '.................';
  const drawer = fields.respondentHi || fields.respondentEn || '.................';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[10.5px] leading-[1.68] text-[#141413]">
      <div className="space-y-2.5">
        <div className="border-b border-[#141413] pb-2 text-center">
          <div className="text-[9.5px] font-semibold text-[#575752]">{extra.dispatchMode} द्वारा</div>
          <h2 className="text-[17px] font-bold">विधिक मांग नोटिस (Legal Demand Notice)</h2>
          <div className="text-[9.5px] text-[#575752]">धारा 138, परक्राम्य लिखत अधिनियम, 1881 (Negotiable Instruments Act, 1881)</div>
        </div>

        <div className="flex justify-between text-[10px]">
          <span><strong>स्थान:</strong> {extra.filingPlace}</span>
          <span><strong>दिनांक:</strong> <span className="tabular-nums-strict">{dateDisplay}</span></span>
        </div>

        <div className="border border-[#E4E4DF] bg-[#F7F7F5] p-2 text-[10px]">
          <div><strong>प्रति (Noticee / Drawer):</strong> {drawer}</div>
          {extra.noticeeAddress && <div><strong>पता:</strong> {extra.noticeeAddress}</div>}
          <div><strong>अंतर्गत (Under instructions of Client):</strong> {client}</div>
        </div>

        <p className="text-justify">
          मेरे पक्षकार <strong>{client}</strong> के निर्देश एवं अधिकार के अंतर्गत मैं आपको यह विधिक मांग नोटिस प्रेषित करता हूँ:
        </p>

        <ol className="list-decimal space-y-1.5 pl-4 text-justify text-[10px]">
          <li>यह कि आपने वैधानिक देयता/ऋण के निर्वहन हेतु मेरे पक्षकार के पक्ष में चेक क्रमांक <strong className="tabular-nums-strict">{extra.chequeNo || '________'}</strong>, दिनांक <strong className="tabular-nums-strict">{extra.chequeDate || '________'}</strong>, राशि <strong className="tabular-nums-strict">₹{extra.chequeAmount || '________'}</strong>, बैंक <strong>{extra.chequeBank}</strong> जारी किया था।</li>
          <li>यह कि जब मेरे पक्षकार ने उक्त चेक भुगतान हेतु प्रस्तुत किया, तो वह बैंक रिटर्न मेमो दिनांक <strong className="tabular-nums-strict">{extra.returnMemoDate || '________'}</strong> द्वारा <em>&quot;{extra.dishonourReason}&quot;</em> के कारण अनादरित हो गया।</li>
          <li>यह कि एतद्द्वारा आपसे मांग की जाती है कि इस नोटिस की प्राप्ति के <strong>15 दिवस (पंद्रह दिन)</strong> के भीतर उक्त अनादरित चेक की राशि <strong>₹{extra.chequeAmount || '________'}</strong> का भुगतान मेरे पक्षकार को करें।</li>
          <li>यह कि निर्धारित 15 दिन में भुगतान न करने पर मेरे पक्षकार को सक्षम न्यायालय के समक्ष धारा 138/142 NI Act के अंतर्गत आपराधिक परिवाद प्रस्तुत करने हेतु बाध्य होना पड़ेगा, जिसका संपूर्ण व्यय एवं दायित्व आपका होगा।</li>
        </ol>
      </div>

      {includeAdvocateFooter && (
        <div className="mt-4 border-t border-[#141413] pt-2 text-right text-[10px]">
          <div className="font-bold">{fields.advocateNameHi || fields.advocateNameEn}</div>
          <div className="text-[9px] text-[#575752] tabular-nums-strict">पंजीयन क्र.: {fields.barCouncilNo} | मो.: {fields.advocatePhone}</div>
          <div className="text-[9px] text-[#575752]">{fields.chamberAddressHi || fields.chamberAddressEn}</div>
        </div>
      )}
    </div>
  );
};

/**
 * 9. Maintenance Application (Sec. 144 BNSS / Old Sec. 125 CrPC)
 */
export const Maintenance144VerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const court = fields.courtNameHi || fields.courtNameEn || 'माननीय प्रधान न्यायाधीश, कुटुम्ब न्यायालय';
  const petitioner = fields.petitionerHi || fields.petitionerEn || '.................';
  const respondent = fields.respondentHi || fields.respondentEn || '.................';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[10.5px] leading-[1.65] text-[#141413]">
      <div className="space-y-2.5">
        <div className="border-b border-[#141413] pb-2 text-center">
          <div className="text-[11px] font-semibold">समक्ष न्यायालय: {court}</div>
          <h2 className="mt-1 text-[16px] font-bold">भरण-पोषण आवेदन पत्र</h2>
          <div className="text-[9.5px] text-[#575752]">(अंतर्गत धारा 144 भारतीय नागरिक सुरक्षा संहिता, 2023 — पूर्व धारा 125 दं.प्र.सं.)</div>
        </div>

        <div className="text-[10px] font-semibold">प्रकरण क्र.: <span className="tabular-nums-strict">{fields.caseNumber || '_____ / 2026'}</span></div>
        <div className="border-y border-[#D1D1CA] py-1.5 text-center">
          <div className="font-semibold">{petitioner} — प्रार्थीगण</div>
          <div className="text-[9.5px] font-bold">विरुद्ध</div>
          <div className="font-semibold">{respondent} — अनावेदक</div>
        </div>

        <ol className="list-decimal space-y-1.5 pl-4 text-justify text-[10px]">
          <li>यह कि प्रार्थिनी एवं आश्रित <strong>{extra.dependentsDetail}</strong> अनावेदक की विधिपूर्ण पत्नी/संतान हैं{extra.marriageDate ? ` (विवाह दिनांक: ${extra.marriageDate})` : ''}।</li>
          <li>यह कि अनावेदक बिना किसी उचित कारण के दिनांक <strong>{extra.separationDate || '________'}</strong> से प्रार्थीगण के भरण-पोषण में उपेक्षा एवं इनकार कर रहा है।</li>
          <li>यह कि प्रार्थीगण अपने स्वयं के भरण-पोषण हेतु असमर्थ हैं जबकि अनावेदक पर्याप्त आय{extra.respondentIncome ? ` (अनुमानित: ₹${extra.respondentIncome}/माह)` : ''} अर्जित करता है।</li>
          <li>यह कि माननीय सर्वोच्च न्यायालय के निर्णय <em>Rajnesh v. Neha</em> के अनुपालन में संपत्ति एवं देयता का शपथपत्र संलग्न है।</li>
        </ol>

        <p className="border border-[#E4E4DF] bg-[#F7F7F5] p-2 text-justify text-[10px]">
          <strong>प्रार्थना:</strong> अतः माननीय न्यायालय से विनम्र प्रार्थना है कि अनावेदक को आदेशित किया जाए कि वह प्रार्थीगण को प्रतिमाह <strong className="tabular-nums-strict">₹{extra.monthlyMaintenance}</strong> अंतरिम एवं अंतिम भरण-पोषण तथा वाद व्यय अदा करे।
        </p>
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-[#D1D1CA] pt-2 text-[9.5px]">
        <span>स्थान: {extra.filingPlace} | दिनांक: <span className="tabular-nums-strict">{dateDisplay}</span></span>
        {includeAdvocateFooter && (
          <div className="text-right">
            <div className="font-semibold">{fields.advocateNameHi || fields.advocateNameEn}</div>
            <div className="tabular-nums-strict text-[#575752]">{fields.barCouncilNo}</div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * 10. Joint Compromise / Razinama Application (Sec. 359 BNSS / Order 23 Rule 3 CPC)
 */
export const RazinamaVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const court = fields.courtNameHi || fields.courtNameEn || '.................';
  const petitioner = fields.petitionerHi || fields.petitionerEn || '.................';
  const respondent = fields.respondentHi || fields.respondentEn || '.................';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[10.5px] leading-[1.68] text-[#141413]">
      <div className="space-y-2.5">
        <div className="border-b border-[#141413] pb-2 text-center">
          <div className="text-[11px] font-semibold">समक्ष न्यायालय: {court}</div>
          <h2 className="mt-1 text-[17px] font-bold">संयुक्त राजीनामा / समझौता आवेदन पत्र</h2>
          <div className="text-[9.5px] text-[#575752]">(धारा 359 बीएनएसएस, 2023 [पूर्व धारा 320 CrPC] / आदेश 23 नियम 3 व्य.प्र.सं.)</div>
        </div>

        <div className="flex justify-between text-[10px]">
          <span><strong>प्रकरण क्र.:</strong> <span className="tabular-nums-strict">{fields.caseNumber || '_____ / 2026'}</span></span>
          <span><strong>धारा:</strong> {fields.actSection || '—'}</span>
        </div>

        <div className="border-y border-[#D1D1CA] py-1.5 text-center">
          <div className="font-semibold">{petitioner} — वादी / परिवादी</div>
          <div className="text-[9.5px] font-bold">विरुद्ध</div>
          <div className="font-semibold">{respondent} — प्रतिवादी / अभियुक्त</div>
        </div>

        <p className="text-justify">
          दोनों पक्षकार संयुक्त रूप से निम्नलिखित निवेदन प्रस्तुत करते हैं:
        </p>
        <p className="border border-[#E4E4DF] bg-[#F7F7F5] p-2.5 text-justify text-[10px]">
          {extra.compromiseTerms}
        </p>
        <p className="text-justify text-[10px]">
          अब दोनों पक्षकारों के मध्य कोई विवाद शेष नहीं है। अतः माननीय न्यायालय से विनम्र प्रार्थना है कि राजीनामा स्वीकार कर प्रकरण को समाप्त / दोषमुक्त करने का आदेश पारित करने की कृपा करें।
        </p>
      </div>

      <table className="mt-4 w-full border-collapse border border-[#141413] text-[10px]">
        <tbody>
          <tr>
            <td className="w-1/2 border-r border-[#141413] p-2">
              <div className="h-6" />
              <div className="font-semibold">हस्ताक्षर प्रथम पक्ष ({petitioner})</div>
            </td>
            <td className="p-2">
              <div className="h-6" />
              <div className="font-semibold">हस्ताक्षर द्वितीय पक्ष ({respondent})</div>
            </td>
          </tr>
        </tbody>
      </table>
      {includeAdvocateFooter && (
        <div className="mt-2 flex justify-between text-[9px] text-[#575752]">
          <span>दिनांक: <span className="tabular-nums-strict">{dateDisplay}</span> | स्थान: {extra.filingPlace}</span>
          <span>{fields.advocateNameHi || fields.advocateNameEn} ({fields.barCouncilNo})</span>
        </div>
      )}
    </div>
  );
};

/**
 * 11. Talwana Memo (Process Fee & Summons Issuance Memo)
 */
export const TalwanaMemoVerifiedForm: React.FC<VerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const court = fields.courtNameHi || fields.courtNameEn || '.................';
  const petitioner = fields.petitionerHi || fields.petitionerEn || '.................';
  const respondent = fields.respondentHi || fields.respondentEn || '.................';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[10.5px] leading-[1.65] text-[#141413]">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2 border-b border-[#141413] pb-2">
          <div className="flex-1 text-center">
            <h2 className="text-[18px] font-bold">तलवाना मेमो (Process Fee Memo)</h2>
            <div className="text-[9.5px] text-[#575752]">समन / नोटिस / वारंट जारी करने हेतु प्रोसेस फीस विवरण</div>
          </div>
          <div className="shrink-0 border border-dashed border-[#6E6E68] px-2.5 py-1.5 text-center text-[9px]">
            कोर्ट फीस स्टाम्प
            <br />
            <strong className="tabular-nums-strict">₹{extra.processFeeAmount}</strong>
          </div>
        </div>

        <div className="space-y-1 text-[10px]">
          <div><strong>न्यायालय:</strong> {court}</div>
          <div className="flex justify-between">
            <span><strong>प्रकरण क्र.:</strong> <span className="tabular-nums-strict">{fields.caseNumber || '_____ / 2026'}</span></span>
            <span><strong>नियत पेशी:</strong> <span className="tabular-nums-strict">{dateDisplay}</span></span>
          </div>
          <div><strong>पक्षकार:</strong> {petitioner} विरुद्ध {respondent}</div>
        </div>

        <table className="w-full border-collapse border border-[#141413] text-[10px]">
          <thead>
            <tr className="bg-[#F7F7F5]">
              <th className="border border-[#141413] px-2 py-1 text-left">प्रार्थी / आदेशिका विवरण</th>
              <th className="border border-[#141413] px-2 py-1 text-right w-28">शुल्क (₹)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-[#141413] p-2">
                {extra.talwanaRecipients}
                <div className="mt-1 text-[9px] text-[#575752]">तामीली माध्यम: <strong>{extra.serviceMode}</strong> | समन एवं वाद-पत्र की प्रतियाँ संलग्न कर प्रस्तुत।</div>
              </td>
              <td className="border border-[#141413] p-2 text-right font-semibold tabular-nums-strict">
                ₹{extra.processFeeAmount}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {includeAdvocateFooter && (
        <div className="mt-4 flex items-end justify-between border-t border-[#D1D1CA] pt-2 text-[9.5px]">
          <span>स्थान: {extra.filingPlace}</span>
          <div className="text-right">
            <div className="font-semibold">{fields.advocateNameHi || fields.advocateNameEn}</div>
            <div className="tabular-nums-strict text-[#575752]">{fields.barCouncilNo}</div>
          </div>
        </div>
      )}
    </div>
  );
};
