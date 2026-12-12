import {
  DocumentTypeConfig,
  OfficeHeaderProfile,
  RecipientEntry,
  SignatureProfile,
  DistributionEntry,
  SecretariatKnowledgeRule,
  TemplateSectionBlock,
  DocumentLayoutStyle,
  FormatBlueprintStep,
  OcrConvertedLetterResult,
} from '../types';
import { deepNormalizeNFC, normalizeBanglaNFC } from '../utils/unicodeUtils';
import {
  callUnifiedWebAI,
  RetryProgressCallback,
  WebAiClientError,
} from './webAiService';

export type { RetryProgressCallback };
export { WebAiClientError as GeminiClientApiError };

export async function transcribeBengaliAudio(
  audioBase64: string,
  mimeType: string,
  contextHint?: string,
  onRetryProgress?: RetryProgressCallback
): Promise<string> {
  const promptText = contextHint
    ? `নিচের বাংলা অডিও বক্তব্যটি হুবহু এবং শুদ্ধ বাংলায় ট্রান্সক্রাইব (Transcribe) করুন। প্রেক্ষাপট: ${contextHint}। শুধুমাত্র ট্রান্সক্রাইব করা বাংলা টেক্সটটি আউটপুট হিসেবে দিন, কোনো অতিরিক্ত ব্যাখ্যা দেবেন না।`
    : 'নিচের বাংলা অডিও বক্তব্যটি হুবহু এবং শুদ্ধ বাংলায় ট্রান্সক্রাইব (Transcribe) করুন। শুধুমাত্র ট্রান্সক্রাইব করা বাংলা টেক্সটটি আউটপুট হিসেবে দিন, কোনো অতিরিক্ত ব্যাখ্যা দেবেন না।';

  const res = await callUnifiedWebAI({
    prompt: promptText,
    attachment: {
      mimeType: mimeType || 'audio/webm',
      base64Data: audioBase64,
      fileName: 'voice.webm',
    },
    onRetryProgress,
  });
  return normalizeBanglaNFC(res.text);
}

export async function parseVoiceHeaderWithAI(
  instruction: string,
  onRetryProgress?: RetryProgressCallback
): Promise<Partial<OfficeHeaderProfile>> {
  const res = await callUnifiedWebAI<Partial<OfficeHeaderProfile>>({
    systemInstruction:
      'আপনি বাংলাদেশ সচিবালয় নির্দেশমালা বিশেষজ্ঞ। ব্যবহারকারীর প্রদত্ত টেক্সট বা ভয়েস নির্দেশনা থেকে দাপ্তরিক হেডার তথ্য নিষ্কাশন করুন এবং শুধুমাত্র valid JSON রিটার্ন করুন। কোনো তথ্য অনুপস্থিত থাকলে খালি স্ট্রিং "" রাখুন, কাল্পনিক তথ্য যোগ করবেন না।',
    prompt: `ব্যবহারকারীর নিচের নির্দেশনা থেকে বাংলাদেশ সরকারের দাপ্তরিক হেডারের তথ্যগুলো আলাদা করে নিচের JSON ফরম্যাটে দিন।
যদি "গণপ্রজাতন্ত্রী বাংলাদেশ সরকার" উল্লেখ না-ও থাকে, তবে সরকারি অফিস হলে countryName এ "গণপ্রজাতন্ত্রী বাংলাদেশ সরকার" দিতে পারেন।

JSON Schema:
{
  "profileName": "প্রোফাইলের সংক্ষিপ্ত নাম",
  "countryName": "গণপ্রজাতন্ত্রী বাংলাদেশ সরকার",
  "ministry": "মন্ত্রণালয়ের নাম (উল্লেখ থাকলে)",
  "division": "বিভাগের নাম (উল্লেখ থাকলে)",
  "directorate": "অধিদপ্তর/পরিদপ্তরের নাম (উল্লেখ থাকলে)",
  "department": "দপ্তর বা শাখার নাম (উল্লেখ থাকলে)",
  "officeName": "কার্যালয়ের মূল নাম",
  "officeAddress": "কার্যালয়ের ঠিকানা",
  "phone": "ফোন নম্বর",
  "email": "ইমেইল",
  "website": "ওয়েবসাইট",
  "memoPrefix": "স্মারক নম্বরের প্রিফিক্স"
}

নির্দেশনা: "${instruction}"`,
    expectJson: true,
    onRetryProgress,
  });

  return deepNormalizeNFC(res.json || {});
}

export async function parseVoiceRecipientsWithAI(
  instruction: string,
  onRetryProgress?: RetryProgressCallback
): Promise<{
  recipients: Omit<RecipientEntry, 'id'>[];
  missingFieldsNotice: string;
}> {
  const res = await callUnifiedWebAI<{
    recipients: Omit<RecipientEntry, 'id'>[];
    missingFieldsNotice: string;
  }>({
    systemInstruction:
      'আপনি বাংলাদেশ সরকারের দাপ্তরিক পত্র প্রাপক তথ্য বিশ্লেষক। শুধুমাত্র প্রদত্ত তথ্য থেকে প্রাপকদের তালিকা তৈরি করে valid JSON রিটার্ন করুন। কোনো নাম, পদবি বা ঠিকানা নিজে থেকে অনুমান বা আবিষ্কার করবেন না।',
    prompt: `ব্যবহারকারীর নিচের নির্দেশনা থেকে প্রাপকের (এক বা একাধিক) তথ্য নিষ্কাশন করে JSON ফরম্যাটে দিন। যেটি উল্লেখ নেই সেটি খালি ("") রাখুন।

JSON Schema:
{
  "recipients": [
    {
      "name": "",
      "designation": "",
      "office": "",
      "address": "",
      "additionalDetails": ""
    }
  ],
  "missingFieldsNotice": "যদি পদবি বা অফিস বা ঠিকানা অনুপস্থিত থাকে তবে সংক্ষিপ্ত বাংলা বার্তা, অন্যথায় খালি স্ট্রিং"
}

নির্দেশনা: "${instruction}"`,
    expectJson: true,
    onRetryProgress,
  });

  return deepNormalizeNFC(
    res.json || { recipients: [], missingFieldsNotice: '' }
  );
}

export async function parseVoiceDistributionWithAI(
  instruction: string,
  onRetryProgress?: RetryProgressCallback
): Promise<{
  heading: string;
  items: Omit<DistributionEntry, 'id'>[];
}> {
  const res = await callUnifiedWebAI<{
    heading: string;
    items: Omit<DistributionEntry, 'id'>[];
  }>({
    systemInstruction:
      'আপনি বাংলাদেশ সচিবালয় নির্দেশমালা অনুযায়ী অনুলিপি ও বিতরণ তালিকা প্রস্তুতকারী। প্রতিটি প্রাপককে পৃথক আইটেম হিসেবে সাজিয়ে valid JSON রিটার্ন করুন।',
    prompt: `ব্যবহারকারীর নিচের নির্দেশনা থেকে অনুলিপি (Copy/Distribution) প্রাপকদের আলাদা আলাদা এন্ট্রি হিসেবে JSON ফরম্যাটে নিষ্কাশন করুন।
নিয়মাবলি:
১. কখনোই একাধিক প্রাপককে এক লাইনে একত্র করবেন না।
২. কখনোই নিজে থেকে পদবি বা ঠিকানা বানিয়ে লিখবেন না।
৩. প্রাসঙ্গিক actionNote উল্লেখ থাকলে তা দিন, নতুবা "সদয় অবগতির জন্য" বা "অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে" দিন।

JSON Schema:
{
  "heading": "অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো (জ্যেষ্ঠতার ক্রমানুসারে নয়):",
  "items": [
    { "recipientText": "", "actionNote": "" }
  ]
}

নির্দেশনা: "${instruction}"`,
    expectJson: true,
    onRetryProgress,
  });

  return deepNormalizeNFC(res.json || { heading: '', items: [] });
}

export async function parseVoiceSignatureWithAI(
  instruction: string,
  onRetryProgress?: RetryProgressCallback
): Promise<Partial<SignatureProfile>> {
  const res = await callUnifiedWebAI<Partial<SignatureProfile>>({
    systemInstruction:
      'ব্যবহারকারীর নির্দেশনা থেকে স্বাক্ষরকারীর তথ্য নিষ্কাশন করে valid JSON রিটার্ন করুন। যা উল্লেখ নেই তা খালি ("") রাখুন।',
    prompt: `নিচের নির্দেশনা থেকে স্বাক্ষরকারীর নাম, পদবি, কার্যালয়, ফোন ও ইমেইল JSON ফরম্যাটে নিষ্কাশন করুন:
{
  "name": "",
  "designation": "",
  "office": "",
  "phone": "",
  "email": ""
}

নির্দেশনা: "${instruction}"`,
    expectJson: true,
    onRetryProgress,
  });

  return deepNormalizeNFC(res.json || {});
}

export function retrieveRelevantKnowledgeContext(
  docType: DocumentTypeConfig,
  rules: SecretariatKnowledgeRule[]
): string {
  const activeRules = rules.filter((r) => r.isActive);
  const matched = activeRules.filter(
    (r) =>
      r.applicableDocumentTypes.includes('ALL') ||
      r.applicableDocumentTypes.includes(docType.id)
  );
  if (matched.length === 0) {
    return 'বাংলাদেশ সচিবালয় নির্দেশমালা, ২০১৪ মোতাবেক প্রমিত দাপ্তরিক ফরম্যাট ও ভাষা অনুসরণ করুন।';
  }
  return matched
    .map(
      (r) =>
        `[${r.instructionNumber}: ${r.title} | সূত্র: ${r.sourceTitle} | সংস্করণ: ${r.version}]\n${r.content}`
    )
    .join('\n\n');
}

export interface GenerateDocumentPayload {
  documentType: DocumentTypeConfig;
  header: OfficeHeaderProfile;
  memoNumber: string;
  dateBn: string;
  dateEn: string;
  useCurrentDate: boolean;
  recipients: RecipientEntry[];
  subjectInstruction: string;
  bodyInstruction: string;
  referenceInstruction: string;
  attachmentsInstruction: string;
  distributionInstruction: string | DistributionEntry[];
  distributionHeading: string;
  signature: SignatureProfile;
  knowledgeRules: SecretariatKnowledgeRule[];
}

export interface GenerateDocumentAIResponse {
  document_type: string;
  language: string;
  memo_number: string;
  date_bn: string;
  date_en: string;
  subject: string;
  reference: string;
  salutation: string;
  main_body: string[];
  closing: string;
  distribution_heading: string;
  distribution: { recipientText: string; actionNote: string }[];
  attachments: string[];
  missing_information: string[];
  validation_warnings: string[];
  applied_rules: string[];
  _meta?: {
    provider?: string;
    modelUsed?: string;
  };
}

export async function generateOfficialDocumentWithAI(
  payload: GenerateDocumentPayload,
  onRetryProgress?: RetryProgressCallback
): Promise<GenerateDocumentAIResponse> {
  const knowledgeContext = retrieveRelevantKnowledgeContext(
    payload.documentType,
    payload.knowledgeRules
  );

  const systemPrompt = `আপনি "সরকারি পত্র সহায়ক (Government Document Assistant)" - বাংলাদেশ সচিবালয় নির্দেশমালা, ২০১৪ (সংশোধিত) এবং সরকারি দাপ্তরিক পত্র যোগাযোগের একজন সর্বোচ্চ পর্যায়ের বিশেষজ্ঞ।

বাধ্যতামূলক আচরণবিধি (MANDATORY AI RULES):
১. কখনোই কোনো সরকারি বিধি, আইন, পরিপত্র নম্বর, সূত্র নম্বর, তারিখ, অনুমোদন বা সরকারি সিদ্ধান্ত নিজে থেকে বানিয়ে (invent/fabricate) লিখবেন না।
২. ব্যবহারকারীর মূল বক্তব্যের অর্থ কখনোই পরিবর্তন করবেন না।
৩. কখনোই কোনো ব্যক্তির নাম, পদবি, কার্যালয়, ঠিকানা বা কর্তৃপক্ষ নিজে থেকে আবিষ্কার করবেন না।
৪. কখনোই ধরে নেবেন না যে কোনো পত্র বা আদেশ ইতোমধ্যে অনুমোদিত হয়েছে, যদি না ব্যবহারকারী তা স্পষ্টভাবে উল্লেখ করেন।
৫. ব্যবহারকারীর প্রদত্ত সকল তথ্য (সংখ্যা, তারিখ, নাম, পদবি, স্থান) অবিকল সংরক্ষণ করবেন।
৬. যদি পত্রের ধরনের জন্য অত্যাবশ্যকীয় কোনো তথ্য (যেমন: প্রাপকের পদবি/ঠিকানা, মূল বিষয়বস্তু, তারিখ বা প্রাসঙ্গিক তথ্য) অনুপস্থিত থাকে, তবে তা নিজে থেকে পূরণ না করে "missing_information" তালিকায় স্পষ্ট ও সংক্ষিপ্ত বাংলায় উল্লেখ করুন।
৭. ব্যবহারকারী যে তথ্য ইতোমধ্যে দিয়েছেন তা পুনরায় "missing_information"-এ চাইবেন না।
৮. ব্যবহারকারীর প্রদত্ত স্মারক নম্বর (memoNumber) ও তারিখ অপরিবর্তিত রাখুন।
৯. ঘরোয়া বা কথ্য বাংলা নির্দেশনাকে প্রমিত, মার্জিত, শ্রদ্ধাশীল ও আনুষ্ঠানিক বাংলাদেশি দাপ্তরিক বাংলায় রূপান্তর করুন (বিশেষ করে শুদ্ধ ইউনিকোড 'য়', 'ড়', 'ঢ়' ব্যবহার করুন)।
১০. নির্বাচিত পত্রের ধরন (${payload.documentType?.nameBn || 'সরকারি পত্র'} - Layout: ${payload.documentType?.layoutStyle || 'official_letter'}) অনুযায়ী যথাযথ কাঠামো, সম্ভাষণ, অনুচ্ছেদ বিন্যাস এবং সমাপনী বাক্য (যেমন: সরকারি পত্রে "মহোদয়", অফিস আদেশে সরাসরি আদেশমূলক অনুচ্ছেদ, আধা-সরকারি পত্রে "প্রিয় মহোদয়" ও "আপনার বিশ্বস্ত") ব্যবহার করুন।
১১. প্রদত্ত সচিবালয় নির্দেশমালা জ্ঞানভাণ্ডার (Knowledge Base Context) এবং চূড়ান্তকৃত ধাপে ধাপে ব্লুপ্রিন্ট ও লককৃত ফরম্যাট কাঠামো কঠোরভাবে অনুসরণ করুন এবং উত্তর অবশ্যই valid JSON ফরম্যাটে দিন।`;

  const blueprintStepsText =
    Array.isArray(payload.documentType?.formatBlueprintSteps) &&
    payload.documentType.formatBlueprintSteps.length > 0
      ? payload.documentType.formatBlueprintSteps
          .map((s, idx) => `ধাপ ${s.step || idx + 1} (${s.title}): ${s.detail}`)
          .join('\n')
      : 'প্রমিত সচিবালয় নির্দেশমালা ধাপসমূহ';

  const lockedBlocksSummary =
    Array.isArray(payload.documentType?.blockLayout) &&
    payload.documentType.blockLayout.length > 0
      ? payload.documentType.blockLayout
          .filter((b) => b.enabled)
          .map(
            (b, idx) =>
              `${idx + 1}. [${b.type}] ${b.labelBn} (অবস্থান: ${b.position}${
                b.customHeading ? `, শিরোনাম: "${b.customHeading}"` : ''
              })`
          )
          .join('\n')
      : 'ডিফল্ট A4 লেআউট ক্রম';

  const userPrompt = `নিচের তথ্যের ভিত্তিতে একটি পূর্ণাঙ্গ সরকারি দলিল/পত্র তৈরি করে নির্ধারিত JSON ফরম্যাটে উত্তর দিন:

[১. পত্রের ধরন ও চূড়ান্তকৃত ফরম্যাট ব্লুপ্রিন্ট]
নাম: ${payload.documentType?.nameBn || ''} (${payload.documentType?.nameEn || ''})
ক্যাটাগরি: ${payload.documentType?.category || ''}
লেআউট শৈলী: ${payload.documentType?.layoutStyle || 'official_letter'}
ফরম্যাট লককৃত: ${Boolean(payload.documentType?.isFormatLocked)}
আবশ্যকীয় ক্ষেত্রসমূহ: ${JSON.stringify(payload.documentType?.mandatoryFields || [])}
খসড়া নির্দেশিকা: ${payload.documentType?.draftingRules || ''}
ধাপে ধাপে ফরম্যাট ব্লুপ্রিন্ট নিয়মাবলি (কঠোরভাবে অনুসরণীয়):
${blueprintStepsText}
চূড়ান্তকৃত অংশের ক্রম ও কাঠামো:
${lockedBlocksSummary}

[২. অফিস হেডার]
${JSON.stringify(payload.header || {}, null, 2)}

[৩. স্মারক নম্বর ও তারিখ]
স্মারক নম্বর: "${payload.memoNumber || ''}"
বাংলা তারিখ: "${payload.dateBn || ''}"
ইংরেজি তারিখ: "${payload.dateEn || ''}"
বর্তমান তারিখ ব্যবহারের অনুমতি: ${Boolean(payload.useCurrentDate)}

[৪. প্রাপকের তথ্য]
${JSON.stringify(payload.recipients || [], null, 2)}

[৫. বিষয় ও সূত্র নির্দেশনা]
বিষয় নির্দেশনা: "${payload.subjectInstruction || ''}"
সূত্র/রেফারেন্স নির্দেশনা: "${payload.referenceInstruction || ''}"

[৬. মূল বক্তব্য / নির্দেশনা (কথ্য বা লিখিত)]
"${payload.bodyInstruction || ''}"

[৭. সংযুক্তি ও অনুলিপি নির্দেশনা]
সংযুক্তি: "${payload.attachmentsInstruction || ''}"
অনুলিপি শিরোনাম: "${payload.distributionHeading || ''}"
অনুলিপি নির্দেশনা/তালিকা: ${JSON.stringify(payload.distributionInstruction || '')}

[৮. স্বাক্ষরকারীর তথ্য]
${JSON.stringify(payload.signature || {}, null, 2)}

[৯. সচিবালয় নির্দেশমালা ও রেফারেন্স জ্ঞানভাণ্ডার (RAG Context)]
${knowledgeContext}

অবশ্যই নিচের JSON কাঠামোতে উত্তর দিন:
{
  "document_type": "${payload.documentType?.nameBn || 'সরকারি পত্র'}",
  "language": "bn",
  "memo_number": "${payload.memoNumber || ''}",
  "date_bn": "${payload.dateBn || ''}",
  "date_en": "${payload.dateEn || ''}",
  "subject": "প্রমিত দাপ্তরিক ভাষায় সংক্ষিপ্ত ও স্পষ্ট বিষয়",
  "reference": "সূত্র (প্রদত্ত হলে, অন্যথায় খালি স্ট্রিং)",
  "salutation": "সম্ভাষণ (প্রযোজ্য ক্ষেত্রে, নতুবা খালি স্ট্রিং)",
  "main_body": ["১ম অনুচ্ছেদ", "২য় অনুচ্ছেদ"],
  "closing": "সমাপনী বক্তব্য (প্রযোজ্য ক্ষেত্রে)",
  "distribution_heading": "${payload.distributionHeading || ''}",
  "distribution": [{ "recipientText": "", "actionNote": "" }],
  "attachments": [],
  "missing_information": [],
  "validation_warnings": [],
  "applied_rules": []
}`;

  const res = await callUnifiedWebAI<GenerateDocumentAIResponse>({
    systemInstruction: systemPrompt,
    prompt: userPrompt,
    expectJson: true,
    onRetryProgress,
  });

  const parsed = res.json || ({} as GenerateDocumentAIResponse);
  return deepNormalizeNFC({
    document_type: parsed.document_type || payload.documentType?.nameBn || 'সরকারি পত্র',
    language: parsed.language || 'bn',
    memo_number: parsed.memo_number ?? payload.memoNumber ?? '',
    date_bn: parsed.date_bn ?? payload.dateBn ?? '',
    date_en: parsed.date_en ?? payload.dateEn ?? '',
    subject: parsed.subject || payload.subjectInstruction || '',
    reference: parsed.reference ?? payload.referenceInstruction ?? '',
    salutation: parsed.salutation ?? payload.documentType?.defaultSalutation ?? '',
    main_body: Array.isArray(parsed.main_body) ? parsed.main_body : [],
    closing: parsed.closing ?? payload.documentType?.defaultClosing ?? '',
    distribution_heading:
      parsed.distribution_heading ?? payload.distributionHeading ?? '',
    distribution: Array.isArray(parsed.distribution) ? parsed.distribution : [],
    attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
    missing_information: Array.isArray(parsed.missing_information)
      ? parsed.missing_information
      : [],
    validation_warnings: Array.isArray(parsed.validation_warnings)
      ? parsed.validation_warnings
      : [],
    applied_rules: Array.isArray(parsed.applied_rules) ? parsed.applied_rules : [],
    _meta: {
      provider: res.provider,
      modelUsed: res.model,
    },
  });
}

export async function reviseDocumentSectionWithAI(
  params: {
    targetSection: 'subject' | 'main_body' | 'single_paragraph' | 'closing';
    currentSubject: string;
    currentText?: string;
    paragraphs?: string[];
    command: string;
    documentTypeName: string;
  },
  onRetryProgress?: RetryProgressCallback
): Promise<{
  revisedText: string;
  revisedParagraphs: string[];
  explanation: string;
}> {
  const systemPrompt = `আপনি বাংলাদেশ সরকারের দাপ্তরিক ভাষা ও সচিবালয় নির্দেশমালা বিশেষজ্ঞ।
ব্যবহারকারীর নির্দেশ অনুযায়ী শুধুমাত্র নির্ধারিত অংশটি (বিষয় অথবা মূল অনুচ্ছেদসমূহ) পরিমার্জন করে valid JSON রিটার্ন করুন।
কঠোর নিয়ম:
১. মূল তথ্য, নাম, তারিখ, সংখ্যা বা ব্যবহারকারীর অভিপ্রেত অর্থ কখনোই পরিবর্তন করবেন না।
২. নতুন কোনো কাল্পনিক তথ্য, আইন বা সূত্র যোগ করবেন না।
৩. শুধুমাত্র যে অংশটি সংশোধন করতে বলা হয়েছে সেটি রিটার্ন করুন।`;

  const prompt = `পত্রের ধরন: ${params.documentTypeName || 'সরকারি পত্র'}
বর্তমান বিষয়: "${params.currentSubject || ''}"
সংশোধনের লক্ষ্যবস্তু (Target): "${params.targetSection}" (subject / main_body / single_paragraph / closing)
বর্তমান টেক্সট: "${params.currentText || ''}"
বর্তমান অনুচ্ছেদসমূহ: ${JSON.stringify(params.paragraphs || [])}

ব্যবহারকারীর সংশোধন নির্দেশ (Command): "${params.command}"

নিচের JSON ফরম্যাটে উত্তর দিন:
{
  "revisedText": "একক টেক্সট (subject, closing, বা single_paragraph) সংশোধিত রূপ",
  "revisedParagraphs": ["main_body অনুচ্ছেদসমূহ সংশোধিত রূপ"],
  "explanation": "কী পরিবর্তন করা হয়েছে তার ১ বাক্যের সংক্ষিপ্ত বাংলা নোট"
}`;

  const res = await callUnifiedWebAI<{
    revisedText: string;
    revisedParagraphs: string[];
    explanation: string;
  }>({
    systemInstruction: systemPrompt,
    prompt,
    expectJson: true,
    onRetryProgress,
  });

  return deepNormalizeNFC(
    res.json || { revisedText: '', revisedParagraphs: [], explanation: '' }
  );
}

function sanitizeTemplateBlocksFromAI(
  rawBlocks: any[],
  idPrefix: string
): TemplateSectionBlock[] {
  const allowedTypes = new Set([
    'header',
    'memo_date',
    'document_title',
    'recipient',
    'subject',
    'reference',
    'salutation',
    'main_body',
    'attachments',
    'signature',
    'distribution',
    'cc_signature',
    'custom_block',
  ]);
  const allowedPositions = new Set(['left', 'center', 'right', 'full', 'split']);

  return (Array.isArray(rawBlocks) ? rawBlocks : []).map((b: any, idx: number) => {
    const safeType = allowedTypes.has(b?.type) ? b.type : 'custom_block';
    const safePosition = allowedPositions.has(b?.position) ? b.position : 'left';
    const rawWidth = Number(b?.widthPercent);
    const safeWidth = Number.isFinite(rawWidth)
      ? Math.max(35, Math.min(100, Math.round(rawWidth)))
      : 100;
    const rawFont = Number(b?.fontSizePt);
    const safeFont = Number.isFinite(rawFont)
      ? Math.max(9.5, Math.min(14.5, Math.round(rawFont * 2) / 2))
      : 11.5;

    return {
      id: `${idPrefix}_${safeType}_${idx}_${Date.now()}`,
      type: safeType,
      labelBn: normalizeBanglaNFC(String(b?.labelBn || 'পত্রের অংশ')).trim(),
      enabled: true,
      order: idx,
      position: safePosition,
      swapSplitSides: Boolean(b?.swapSplitSides),
      widthPercent: safeWidth,
      fontSizePt: safeFont,
      customHeading:
        typeof b?.customHeading === 'string' && b.customHeading.trim()
          ? normalizeBanglaNFC(b.customHeading).trim()
          : undefined,
      sampleContent:
        typeof b?.sampleContent === 'string' && b.sampleContent.trim()
          ? normalizeBanglaNFC(b.sampleContent).trim()
          : undefined,
    };
  });
}

export async function analyzeLetterFormatImageWithAI(
  imageBase64: string,
  mimeType: string,
  templateNameBn?: string,
  onRetryProgress?: RetryProgressCallback
): Promise<{
  detectedLayoutSummaryBn: string;
  blocks: TemplateSectionBlock[];
  modelUsed?: string;
}> {
  const allowedMime = /^image\/(png|jpeg|jpg|webp|gif)$/i.test(mimeType)
    ? mimeType === 'image/jpg'
      ? 'image/jpeg'
      : mimeType
    : 'image/jpeg';

  const promptText = `আপলোড করা সরকারি বা দাপ্তরিক পত্রের ছবিটি মনোযোগ দিয়ে পর্যবেক্ষণ করুন এবং এর লেআউট, প্রতিটি অংশের ক্রম (উপর থেকে নিচে), অনুভূমিক অবস্থান (left/center/right/full/split) এবং তুলনামূলক আকার অনুকরণ করে JSON ফরম্যাটে উত্তর দিন।

অংশের type তালিকা: header, memo_date, document_title, recipient, subject, reference, salutation, main_body, attachments, signature, distribution, cc_signature, custom_block।
${templateNameBn ? `বর্তমান টেমপ্লেট: ${templateNameBn}` : ''}

JSON Schema:
{
  "detectedLayoutSummaryBn": "১ বাক্যের বাংলা সারসংক্ষেপ",
  "blocks": [
    {
      "type": "header",
      "labelBn": "অফিস হেডার",
      "position": "center",
      "swapSplitSides": false,
      "widthPercent": 100,
      "fontSizePt": 11.5,
      "customHeading": "",
      "sampleContent": ""
    }
  ]
}`;

  const res = await callUnifiedWebAI<{
    detectedLayoutSummaryBn: string;
    blocks: any[];
  }>({
    systemInstruction:
      'আপনি একজন বাংলাদেশ সরকারি পত্র লেআউট বিশ্লেষক। আপলোড করা পত্রের ছবির ভিজ্যুয়াল কাঠামো সঠিকভাবে শনাক্ত করে valid JSON রিটার্ন করুন।',
    prompt: promptText,
    expectJson: true,
    attachment: {
      mimeType: allowedMime,
      base64Data: imageBase64,
      fileName: 'letter-layout.jpg',
    },
    onRetryProgress,
  });

  const blocks = sanitizeTemplateBlocksFromAI(
    res.json?.blocks || [],
    'blk_img'
  );
  if (blocks.length === 0) {
    throw new WebAiClientError(
      'ছবিটি থেকে পত্রের অংশগুলো স্পষ্টভাবে শনাক্ত করা যায়নি। অনুগ্রহ করে আরও পরিষ্কার একটি পত্রের ছবি আপলোড করুন।',
      422,
      'BAD_REQUEST',
      false
    );
  }

  return {
    detectedLayoutSummaryBn:
      normalizeBanglaNFC(res.json?.detectedLayoutSummaryBn) ||
      'আপলোড করা ছবি অনুযায়ী পত্রের অংশগুলোর অবস্থান ও আকার সাজানো হয়েছে।',
    blocks,
    modelUsed: res.model,
  };
}

export async function generatePreviewFromBlueprintWithAI(
  params: {
    templateNameBn: string;
    layoutStyle: DocumentLayoutStyle;
    draftingRules: string;
    blueprintSteps: FormatBlueprintStep[];
  },
  onRetryProgress?: RetryProgressCallback
): Promise<{
  detectedLayoutSummaryBn: string;
  blocks: TemplateSectionBlock[];
  modelUsed?: string;
}> {
  const formattedSteps = params.blueprintSteps
    .map(
      (s, idx) =>
        `ধাপ ${s.step || idx + 1}: ${s.title || ''} — ${s.detail || ''}`
    )
    .join('\n');

  const promptText = `নিচের ধাপে ধাপে টেমপ্লেট ব্লুপ্রিন্ট ও খসড়া প্রণয়ন বিধি অনুসরণ করে একটি সম্পূর্ণ A4 প্রিভিউ পত্রের কাঠামো (blocks) এবং নমুনা বিষয়বস্তু JSON আকারে তৈরি করুন।

টেমপ্লেটের নাম: ${params.templateNameBn || 'সরকারি পত্র'}
লেআউট শৈলী: ${params.layoutStyle || 'official_letter'}
খসড়া প্রণয়ন বিধি: ${params.draftingRules || 'বাংলাদেশ সচিবালয় নির্দেশমালা ২০১৪ মোতাবেক'}

ধাপে ধাপে ব্লুপ্রিন্ট নিয়মাবলি:
${formattedSteps}

অংশের অনুমোদিত type: header, memo_date, document_title, recipient, subject, reference, salutation, main_body, attachments, signature, distribution, cc_signature, custom_block।
position: left, center, right, full, বা split।

JSON Schema:
{
  "detectedLayoutSummaryBn": "ব্লুপ্রিন্ট নিয়ম অনুযায়ী তৈরি প্রিভিউ ফরম্যাটের ১ বাক্যের বাংলা সারসংক্ষেপ",
  "blocks": [
    {
      "type": "header",
      "labelBn": "অফিস হেডার",
      "position": "center",
      "swapSplitSides": false,
      "widthPercent": 100,
      "fontSizePt": 11.5,
      "customHeading": "",
      "sampleContent": ""
    }
  ]
}`;

  const res = await callUnifiedWebAI<{
    detectedLayoutSummaryBn: string;
    blocks: any[];
  }>({
    systemInstruction:
      'আপনি বাংলাদেশ সচিবালয় নির্দেশমালা ও সরকারি পত্র ফরম্যাট স্থপতি। প্রদত্ত ব্লুপ্রিন্ট নিয়ম অনুসরণ করে পূর্ণাঙ্গ A4 প্রিভিউ পত্রের blocks valid JSON আকারে রিটার্ন করুন।',
    prompt: promptText,
    expectJson: true,
    onRetryProgress,
  });

  return {
    detectedLayoutSummaryBn:
      normalizeBanglaNFC(res.json?.detectedLayoutSummaryBn) ||
      'ব্লুপ্রিন্ট নিয়মাবলি অনুসরণ করে প্রিভিউ পত্রটি তৈরি করা হয়েছে।',
    blocks: sanitizeTemplateBlocksFromAI(res.json?.blocks || [], 'blk_bp'),
    modelUsed: res.model,
  };
}

export async function ocrConvertLetterWithAI(
  params: {
    fileBase64: string;
    mimeType: string;
    fileName: string;
  },
  onRetryProgress?: RetryProgressCallback
): Promise<OcrConvertedLetterResult> {
  const cleanBase64 = params.fileBase64.includes(',')
    ? params.fileBase64.split(',')[1]
    : params.fileBase64;
  const lowerName = (params.fileName || '').toLowerCase();
  const normalizedMime = (params.mimeType || '').toLowerCase().trim();

  const isImageFile =
    /^image\/(png|jpeg|jpg|webp|gif|bmp)$/i.test(normalizedMime) ||
    /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(lowerName);
  const isPdfFile = normalizedMime === 'application/pdf' || /\.pdf$/i.test(lowerName);

  let extractedFormatLabel = 'Document';
  let attachment: { mimeType: string; base64Data: string; fileName: string } | undefined;
  let extractedTextPrefix = '';

  if (isImageFile || isPdfFile) {
    let safeMime = normalizedMime;
    if (isPdfFile) {
      safeMime = 'application/pdf';
      extractedFormatLabel = 'PDF Document';
    } else {
      if (!safeMime || safeMime === 'image/jpg' || safeMime === 'image/bmp') {
        safeMime = lowerName.endsWith('.png')
          ? 'image/png'
          : lowerName.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
      }
      extractedFormatLabel = `Image (${lowerName.split('.').pop()?.toUpperCase() || 'IMG'})`;
    }
    attachment = {
      mimeType: safeMime,
      base64Data: cleanBase64,
      fileName: params.fileName || 'letter',
    };
  } else {
    // Parse DOC / DOCX / RTF / HTML / TXT via key-free local document text parser
    const parseRes = await fetch('/api/parse-document-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileBase64: cleanBase64,
        mimeType: normalizedMime,
        fileName: params.fileName,
      }),
    });
    const parseJson = await parseRes.json().catch(() => ({}));
    if (!parseRes.ok || !parseJson?.text) {
      throw new WebAiClientError(
        parseJson?.error || 'আপলোড করা ফাইলটি থেকে কোনো লেখা উদ্ধার করা যায়নি।',
        parseRes.status || 422,
        'BAD_REQUEST',
        false
      );
    }
    extractedFormatLabel = parseJson.formatLabel || 'Document';
    extractedTextPrefix = `আপলোড করা ফাইল (${params.fileName}) থেকে প্রাপ্ত মূল টেক্সট:\n"""\n${String(
      parseJson.text
    ).slice(0, 60000)}\n"""\n\n`;
  }

  const prompt = `${extractedTextPrefix}আপলোড করা সরকারি বা দাপ্তরিক পত্রটি নিখুঁতভাবে OCR ও বিশ্লেষণ করে সম্পাদনাযোগ্য (Editable) কাঠামোবদ্ধ JSON ফরম্যাটে রূপান্তর করুন।

কঠোর নিয়মাবলি:
১. পত্রে থাকা প্রতিটি বাংলা ও ইংরেজি শব্দ, সংখ্যা, স্মারক নম্বর, তারিখ, নাম, পদবি, ঠিকানা, বিষয়, সূত্র, মূল বক্তব্য ও অনুলিপি হুবহু এবং শুদ্ধ প্রমিত ইউনিকোড বাংলায় (বিশেষ করে 'য়', 'ড়', 'ঢ়') উদ্ধার করুন। যা পত্রে নেই তা খালি স্ট্রিং "" বা [] রাখুন।
২. raw_ocr_text ফিল্ডে সম্পূর্ণ পত্রটির পরিষ্কার পূর্ণ টেক্সট সংরক্ষণ করুন।
৩. layout_style নির্ধারণ করুন: official_letter, office_order, notification, circular, do_letter, meeting_notice, meeting_minutes, বা certificate।
৪. suggested_reply_reference: এই পত্রের জবাব দিতে চাইলে "সূত্র:" হিসেবে ব্যবহারের জন্য ১ লাইনের প্রস্তুত বাংলা রেফারেন্স তৈরি করুন।
৫. suggested_reply_subject: উত্তর প্রদানের জন্য উপযুক্ত "বিষয়:" প্রস্তাব করুন।
৬. key_points_summary: এই পত্রের মূল বক্তব্যের ২-৪টি সংক্ষিপ্ত বুলেট পয়েন্ট দিন।

অবশ্যই নিচের JSON কাঠামোতে উত্তর দিন:
{
  "raw_ocr_text": "",
  "detected_language": "bn",
  "detected_document_type_name": "সরকারি পত্র",
  "layout_style": "official_letter",
  "header": {
    "countryName": "",
    "ministry": "",
    "division": "",
    "directorate": "",
    "department": "",
    "officeName": "",
    "officeAddress": "",
    "phone": "",
    "email": "",
    "website": ""
  },
  "memo_number": "",
  "date_bn": "",
  "date_en": "",
  "recipients": [
    { "name": "", "designation": "", "office": "", "address": "", "additionalDetails": "" }
  ],
  "subject": "",
  "reference": "",
  "salutation": "",
  "main_body": [],
  "closing": "",
  "signature": { "name": "", "designation": "", "office": "", "phone": "", "email": "" },
  "attachments": [],
  "distribution_heading": "",
  "distribution": [{ "recipientText": "", "actionNote": "" }],
  "suggested_reply_reference": "",
  "suggested_reply_subject": "",
  "key_points_summary": []
}`;

  const res = await callUnifiedWebAI<Record<string, any>>({
    systemInstruction:
      'আপনি বাংলাদেশ সরকারি দাপ্তরিক পত্র OCR ও নথি ডিজিটাইজেশন বিশেষজ্ঞ। ছবি, স্ক্যানকৃত PDF বা ডকুমেন্ট থেকে নির্ভুল ইউনিকোড বাংলা ও ইংরেজি টেক্সট উদ্ধার করে স্ট্রাকচার্ড সম্পাদনাযোগ্য valid JSON রিটার্ন করুন।',
    prompt,
    expectJson: true,
    attachment,
    onRetryProgress,
  });

  const parsed = res.json || {};
  const allowedLayouts = new Set<DocumentLayoutStyle>([
    'official_letter',
    'office_order',
    'notification',
    'circular',
    'do_letter',
    'meeting_notice',
    'meeting_minutes',
    'certificate',
  ]);

  return deepNormalizeNFC({
    rawOcrText: parsed.raw_ocr_text || '',
    detectedLanguage: parsed.detected_language === 'en' ? 'en' : 'bn',
    detectedDocumentTypeName: parsed.detected_document_type_name || 'সরকারি পত্র',
    layoutStyle: allowedLayouts.has(parsed.layout_style)
      ? parsed.layout_style
      : 'official_letter',
    header: parsed.header || {
      countryName: '',
      ministry: '',
      division: '',
      directorate: '',
      department: '',
      officeName: '',
      officeAddress: '',
      phone: '',
      email: '',
      website: '',
    },
    memoNumber: parsed.memo_number || '',
    dateBn: parsed.date_bn || '',
    dateEn: parsed.date_en || '',
    recipients: Array.isArray(parsed.recipients) ? parsed.recipients : [],
    subject: parsed.subject || '',
    reference: parsed.reference || '',
    salutation: parsed.salutation || '',
    mainBody: Array.isArray(parsed.main_body) ? parsed.main_body : [],
    closing: parsed.closing || '',
    signature: parsed.signature || {
      name: '',
      designation: '',
      office: '',
      phone: '',
      email: '',
    },
    attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
    distributionHeading: parsed.distribution_heading || '',
    distribution: Array.isArray(parsed.distribution) ? parsed.distribution : [],
    suggestedReplyReference: parsed.suggested_reply_reference || '',
    suggestedReplySubject: parsed.suggested_reply_subject || '',
    keyPointsSummary: Array.isArray(parsed.key_points_summary)
      ? parsed.key_points_summary
      : [],
    extractedFromFormat: extractedFormatLabel,
    modelUsed: res.model,
  });
}
