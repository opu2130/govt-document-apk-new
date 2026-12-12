import { get, set } from 'idb-keyval';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import {
  GeneratedDocumentData,
  OfficeHeaderProfile,
  SignatureProfile,
  DocumentTypeConfig,
  SecretariatKnowledgeRule,
  AppSettings,
} from '../types';
import {
  DEFAULT_OFFICE_HEADERS,
  DEFAULT_SIGNATURES,
  INITIAL_DOCUMENT_TYPES,
  INITIAL_KNOWLEDGE_RULES,
  DEFAULT_APP_SETTINGS,
} from '../constants';
import { deepNormalizeNFC } from '../utils/unicodeUtils';

const IDB_KEYS = {
  DOCUMENTS: 'bd_gov_docs_v1',
  HEADERS: 'bd_gov_headers_v1',
  SIGNATURES: 'bd_gov_signatures_v1',
  CUSTOM_TEMPLATES: 'bd_gov_custom_templates_v1',
  KNOWLEDGE_RULES: 'bd_gov_knowledge_rules_v1',
  SETTINGS: 'bd_gov_settings_v1',
};

export type CloudSyncErrorKind = 'auth' | 'permission' | 'network' | 'unknown';

export interface ClassifiedCloudError {
  kind: CloudSyncErrorKind;
  messageBn: string;
  technicalDetail: string;
}

export function classifyCloudSyncError(err: unknown): ClassifiedCloudError {
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  let innerError = rawMessage;
  try {
    const parsed = JSON.parse(rawMessage);
    if (parsed && typeof parsed.error === 'string') {
      innerError = parsed.error;
    }
  } catch {
    // Not JSON; keep rawMessage
  }

  const lower = `${rawMessage} ${innerError}`.toLowerCase();

  if (
    lower.includes('auth/unauthenticated') ||
    lower.includes('auth/email-unverified') ||
    lower.includes('unauthenticated') ||
    lower.includes('not signed in') ||
    lower.includes('email_verified')
  ) {
    return {
      kind: 'auth',
      messageBn:
        'প্রমাণীকরণ ত্রুটি (Authentication Error): ক্লাউড সিঙ্কের জন্য যাচাইকৃত গুগল অ্যাকাউন্টে পুনরায় সাইন ইন করুন। আপনার পত্রটি স্থানীয়ভাবে নিরাপদ আছে।',
      technicalDetail: innerError,
    };
  }

  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('insufficient permissions')
  ) {
    return {
      kind: 'permission',
      messageBn:
        'অনুমতি ত্রুটি (Permission Error): ক্লাউড ডাটাবেসে এই নথিটি সংরক্ষণের অনুমতি পাওয়া যায়নি। আপনার পত্রটি স্থানীয়ভাবে নিরাপদ আছে—অনুগ্রহ করে পুনরায় সাইন ইন বা Retry Sync চেষ্টা করুন।',
      technicalDetail: innerError,
    };
  }

  if (
    lower.includes('unavailable') ||
    lower.includes('offline') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('deadline-exceeded') ||
    lower.includes('client is offline')
  ) {
    return {
      kind: 'network',
      messageBn:
        'নেটওয়ার্ক ত্রুটি (Network Error): ইন্টারনেট সংযোগ বিচ্ছিন্ন বা ক্লাউড সার্ভার সাময়িকভাবে অপ্রাপ্য। পত্রটি স্থানীয়ভাবে সংরক্ষিত আছে—সংযোগ ফিরলে Retry Sync দিন।',
      technicalDetail: innerError,
    };
  }

  return {
    kind: 'unknown',
    messageBn:
      'ক্লাউড সিঙ্ক সম্পন্ন করা যায়নি, তবে আপনার পত্রটি স্থানীয়ভাবে নিরাপদে সংরক্ষিত আছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
    technicalDetail: innerError,
  };
}

function sanitizeId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `item_${Date.now()}`;
}

function truncate(str: string | undefined | null, maxLen: number): string {
  if (!str) return '';
  return String(str).slice(0, maxLen);
}

function requireVerifiedCloudUser() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('auth/unauthenticated: User must sign in with Google before cloud sync.');
  }
  if (!user.emailVerified) {
    throw new Error('auth/email-unverified: User email must be verified for cloud sync.');
  }
  return user;
}

// --- LOCAL STORAGE (IndexedDB with localStorage fallback) ---

async function readLocal<T>(key: string, defaultVal: T): Promise<T> {
  try {
    const val = await get<T>(key);
    if (val !== undefined && val !== null) return val;
  } catch (err) {
    console.warn('IndexedDB read fallback to localStorage:', err);
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore
  }
  return defaultVal;
}

async function writeLocal<T>(key: string, val: T): Promise<void> {
  try {
    await set(key, val);
  } catch (err) {
    console.warn('IndexedDB write fallback to localStorage:', err);
  }
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    console.warn('localStorage quota warning:', e);
  }
}

export async function loadAllLocalState(): Promise<{
  documents: GeneratedDocumentData[];
  headers: OfficeHeaderProfile[];
  signatures: SignatureProfile[];
  customTemplates: DocumentTypeConfig[];
  knowledgeRules: SecretariatKnowledgeRule[];
  settings: AppSettings;
}> {
  const [documents, headers, signatures, customTemplates, knowledgeRules, settings] =
    await Promise.all([
      readLocal<GeneratedDocumentData[]>(IDB_KEYS.DOCUMENTS, []),
      readLocal<OfficeHeaderProfile[]>(IDB_KEYS.HEADERS, DEFAULT_OFFICE_HEADERS),
      readLocal<SignatureProfile[]>(IDB_KEYS.SIGNATURES, DEFAULT_SIGNATURES),
      readLocal<DocumentTypeConfig[]>(IDB_KEYS.CUSTOM_TEMPLATES, []),
      readLocal<SecretariatKnowledgeRule[]>(IDB_KEYS.KNOWLEDGE_RULES, INITIAL_KNOWLEDGE_RULES),
      readLocal<AppSettings>(IDB_KEYS.SETTINGS, DEFAULT_APP_SETTINGS),
    ]);

  return deepNormalizeNFC({
    documents,
    headers: headers.length > 0 ? headers : DEFAULT_OFFICE_HEADERS,
    signatures: signatures.length > 0 ? signatures : DEFAULT_SIGNATURES,
    customTemplates,
    knowledgeRules: knowledgeRules.length > 0 ? knowledgeRules : INITIAL_KNOWLEDGE_RULES,
    settings,
  });
}

export async function saveDocumentsLocal(docs: GeneratedDocumentData[]): Promise<void> {
  await writeLocal(IDB_KEYS.DOCUMENTS, docs);
}

export async function saveHeadersLocal(headers: OfficeHeaderProfile[]): Promise<void> {
  await writeLocal(IDB_KEYS.HEADERS, headers);
}

export async function saveSignaturesLocal(sigs: SignatureProfile[]): Promise<void> {
  await writeLocal(IDB_KEYS.SIGNATURES, sigs);
}

export async function saveCustomTemplatesLocal(templates: DocumentTypeConfig[]): Promise<void> {
  await writeLocal(IDB_KEYS.CUSTOM_TEMPLATES, templates);
}

export async function saveKnowledgeRulesLocal(rules: SecretariatKnowledgeRule[]): Promise<void> {
  await writeLocal(IDB_KEYS.KNOWLEDGE_RULES, rules);
}

export async function saveSettingsLocal(settings: AppSettings): Promise<void> {
  await writeLocal(IDB_KEYS.SETTINGS, settings);
}

// --- CLOUD STORAGE (Firebase Firestore Synchronization adhering strictly to firebase-blueprint.json & firestore.rules) ---

function buildSafeDocumentContentPayload(docData: GeneratedDocumentData): string {
  const safeHeader: OfficeHeaderProfile = {
    ...docData.header,
    logoDataUrl:
      docData.header?.logoDataUrl && docData.header.logoDataUrl.length < 35000
        ? docData.header.logoDataUrl
        : undefined,
  };

  const safeSignature: SignatureProfile = {
    ...docData.signature,
    signatureImageDataUrl:
      docData.signature?.signatureImageDataUrl &&
      docData.signature.signatureImageDataUrl.length < 75000
        ? docData.signature.signatureImageDataUrl
        : undefined,
  };

  const basePayload = {
    layoutStyle: docData.layoutStyle,
    language: docData.language,
    banglaFont: docData.banglaFont,
    englishFont: docData.englishFont,
    header: safeHeader,
    recipients: docData.recipients,
    salutation: docData.salutation,
    mainBody: docData.mainBody,
    closing: docData.closing,
    signature: safeSignature,
    distributionHeading: docData.distributionHeading,
    distributionMemoText: docData.distributionMemoText,
    distributionDateText: docData.distributionDateText,
    distribution: docData.distribution,
    attachments: docData.attachments,
    missingInformation: docData.missingInformation,
    validationWarnings: docData.validationWarnings,
    appliedRules: docData.appliedRules,
    rawVoiceTranscripts: docData.rawVoiceTranscripts,
    versionHistory: (docData.versionHistory || []).slice(-10),
    blockLayout: docData.blockLayout,
    isFormatLocked: docData.isFormatLocked,
  };

  let json = JSON.stringify(deepNormalizeNFC(basePayload));
  if (json.length <= 150000) return json;

  // Progressively trim non-essential metadata so JSON remains valid and <= 150000 chars
  const compactPayload = {
    ...basePayload,
    header: { ...safeHeader, logoDataUrl: undefined },
    signature: { ...safeSignature, signatureImageDataUrl: undefined },
    rawVoiceTranscripts: undefined,
    versionHistory: (docData.versionHistory || []).slice(-3),
  };
  json = JSON.stringify(compactPayload);
  if (json.length <= 150000) return json;

  const minimalPayload = {
    ...compactPayload,
    versionHistory: [],
  };
  return JSON.stringify(minimalPayload).slice(0, 150000);
}

export async function syncDocumentToCloud(docData: GeneratedDocumentData): Promise<void> {
  const user = requireVerifiedCloudUser();

  const docId = sanitizeId(docData.id);
  const path = `documents/${docId}`;
  const docRef = doc(db, 'documents', docId);

  const mutableFields = {
    title: truncate(docData.title || docData.subject || 'সরকারি পত্র', 300),
    category: truncate(docData.category, 100),
    documentTypeId: truncate(docData.documentTypeId, 100),
    documentTypeName: truncate(docData.documentTypeName, 150),
    status: docData.status === 'final' ? 'final' : 'draft',
    memoNumber: truncate(docData.memoNumber, 150),
    dateBn: truncate(docData.dateBn, 100),
    dateEn: truncate(docData.dateEn, 100),
    subject: truncate(docData.subject, 500),
    reference: truncate(docData.reference, 500),
    contentPayload: buildSafeDocumentContentPayload(docData),
    updatedAt: serverTimestamp(),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    const existingData = existingSnap.data();
    const isLegacyDoc = !('ownerUid' in existingData) && existingData.userId === user.uid;
    const updatePayload = isLegacyDoc
      ? { ...mutableFields, ownerUid: user.uid }
      : mutableFields;
    try {
      await updateDoc(docRef, updatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const createPayload = {
      id: docId,
      ownerUid: user.uid,
      ...mutableFields,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(docRef, createPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function deleteDocumentFromCloud(rawDocId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const docId = sanitizeId(rawDocId);
  const path = `documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncHeaderToCloud(header: OfficeHeaderProfile): Promise<void> {
  const user = requireVerifiedCloudUser();

  const headerId = sanitizeId(header.id);
  const path = `headers/${headerId}`;
  const docRef = doc(db, 'headers', headerId);

  const mutableFields = {
    profileName: truncate(header.profileName, 150),
    countryName: truncate(header.countryName, 150),
    ministry: truncate(header.ministry, 200),
    division: truncate(header.division, 200),
    directorate: truncate(header.directorate, 200),
    department: truncate(header.department, 200),
    officeName: truncate(header.officeName, 250),
    officeAddress: truncate(header.officeAddress, 1500),
    phone: truncate(header.phone, 100),
    email: truncate(header.email, 150),
    website: truncate(header.website, 150),
    memoPrefix: truncate(header.memoPrefix, 150),
    isDefault: Boolean(header.isDefault),
    updatedAt: serverTimestamp(),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    const existingData = existingSnap.data();
    const isLegacyDoc = !('ownerUid' in existingData) && existingData.userId === user.uid;
    try {
      await updateDoc(
        docRef,
        isLegacyDoc ? { ...mutableFields, ownerUid: user.uid } : mutableFields
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        id: headerId,
        ownerUid: user.uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function deleteHeaderFromCloud(rawHeaderId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const headerId = sanitizeId(rawHeaderId);
  const path = `headers/${headerId}`;
  try {
    await deleteDoc(doc(db, 'headers', headerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncSignatureToCloud(sig: SignatureProfile): Promise<void> {
  const user = requireVerifiedCloudUser();

  const sigId = sanitizeId(sig.id);
  const path = `signatures/${sigId}`;
  const docRef = doc(db, 'signatures', sigId);

  const mutableFields = {
    name: truncate(sig.name, 150),
    designation: truncate(sig.designation, 200),
    office: truncate(sig.office, 250),
    phone: truncate(sig.phone, 100),
    email: truncate(sig.email, 150),
    isDefault: Boolean(sig.isDefault),
    updatedAt: serverTimestamp(),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    const existingData = existingSnap.data();
    const isLegacyDoc = !('ownerUid' in existingData) && existingData.userId === user.uid;
    try {
      await updateDoc(
        docRef,
        isLegacyDoc ? { ...mutableFields, ownerUid: user.uid } : mutableFields
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        id: sigId,
        ownerUid: user.uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function deleteSignatureFromCloud(rawSigId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const sigId = sanitizeId(rawSigId);
  const path = `signatures/${sigId}`;
  try {
    await deleteDoc(doc(db, 'signatures', sigId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTemplateToCloud(tpl: DocumentTypeConfig): Promise<void> {
  const user = requireVerifiedCloudUser();

  const templateId = sanitizeId(tpl.id);
  const path = `templates/${templateId}`;
  const docRef = doc(db, 'templates', templateId);

  const buildSafeTemplateBodyJson = (): string => {
    const payload: Record<string, unknown> = {
      sampleBodyPrompt: tpl.sampleBodyPrompt || '',
      categoryNameBn: tpl.categoryNameBn || '',
      draftingRules: tpl.draftingRules || '',
      defaultSalutation: tpl.defaultSalutation || '',
      defaultClosing: tpl.defaultClosing || '',
      defaultDistributionHeading: tpl.defaultDistributionHeading || '',
      requiresRecipient: Boolean(tpl.requiresRecipient),
      allowsMultipleRecipients: Boolean(tpl.allowsMultipleRecipients),
      requiresSubject: Boolean(tpl.requiresSubject),
      requiresReference: Boolean(tpl.requiresReference),
      requiresSalutation: Boolean(tpl.requiresSalutation),
      mandatoryFields: tpl.mandatoryFields || [],
      optionalFields: tpl.optionalFields || [],
      isCustom: Boolean(tpl.isCustom),
      blockLayout: tpl.blockLayout || undefined,
      isFormatLocked: Boolean(tpl.isFormatLocked),
      formatBlueprintSteps: tpl.formatBlueprintSteps || undefined,
      finalizedMethod: tpl.finalizedMethod || undefined,
      finalizedSummaryBn: tpl.finalizedSummaryBn
        ? truncate(tpl.finalizedSummaryBn, 300)
        : undefined,
      finalizedReferenceImageName: tpl.finalizedReferenceImageName
        ? truncate(tpl.finalizedReferenceImageName, 160)
        : undefined,
      finalizedAt: tpl.finalizedAt || undefined,
    };

    let serialized = JSON.stringify(payload);
    if (serialized.length <= 9900) return serialized;

    // Trim long sampleContent fields inside blockLayout to keep valid JSON within 10000 chars
    if (Array.isArray(tpl.blockLayout)) {
      payload.blockLayout = tpl.blockLayout.map((b) => ({
        ...b,
        sampleContent: b.sampleContent ? truncate(b.sampleContent, 300) : undefined,
        customHeading: b.customHeading ? truncate(b.customHeading, 120) : undefined,
      }));
      serialized = JSON.stringify(payload);
      if (serialized.length <= 9900) return serialized;
    }

    // Trim long blueprint step details if still over limit
    if (Array.isArray(tpl.formatBlueprintSteps)) {
      payload.formatBlueprintSteps = tpl.formatBlueprintSteps.map((s) => ({
        step: s.step,
        title: truncate(s.title, 80),
        detail: truncate(s.detail, 180),
      }));
      serialized = JSON.stringify(payload);
      if (serialized.length <= 9900) return serialized;
    }

    payload.draftingRules = truncate(tpl.draftingRules || '', 400);
    payload.sampleBodyPrompt = truncate(tpl.sampleBodyPrompt || '', 400);
    return JSON.stringify(payload);
  };

  const extendedBodyJson = buildSafeTemplateBodyJson();

  const mutableFields = {
    nameBn: truncate(tpl.nameBn, 200),
    nameEn: truncate(tpl.nameEn, 200),
    category: truncate(tpl.category, 100),
    description: truncate(tpl.description, 500),
    layoutStyle: tpl.layoutStyle,
    sampleSubject: truncate(tpl.sampleSubject, 400),
    sampleBody: extendedBodyJson,
    isActive: Boolean(tpl.isActive),
    updatedAt: serverTimestamp(),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    const existingData = existingSnap.data();
    const isLegacyDoc = !('ownerUid' in existingData) && existingData.userId === user.uid;
    try {
      await updateDoc(
        docRef,
        isLegacyDoc ? { ...mutableFields, ownerUid: user.uid } : mutableFields
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        id: templateId,
        ownerUid: user.uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function deleteTemplateFromCloud(rawTemplateId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const templateId = sanitizeId(rawTemplateId);
  const path = `templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function queryOwnedCollection(
  collectionName: string,
  uid: string
): Promise<Map<string, Record<string, any>>> {
  const merged = new Map<string, Record<string, any>>();

  // 1. Canonical ownerUid query
  try {
    const qOwner = query(collection(db, collectionName), where('ownerUid', '==', uid));
    const snap = await getDocs(qOwner);
    snap.forEach((docSnap) => {
      merged.set(docSnap.id, docSnap.data());
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }

  // 2. Backward-compatible legacy userId query (for records saved before ownerUid migration)
  try {
    const qLegacy = query(collection(db, collectionName), where('userId', '==', uid));
    const snap = await getDocs(qLegacy);
    snap.forEach((docSnap) => {
      if (!merged.has(docSnap.id)) {
        merged.set(docSnap.id, docSnap.data());
      }
    });
  } catch {
    // Legacy query optional; canonical ownerUid results remain intact
  }

  return merged;
}

export async function fetchAllFromCloud(): Promise<{
  cloudDocs: GeneratedDocumentData[];
  cloudHeaders: OfficeHeaderProfile[];
  cloudSignatures: SignatureProfile[];
  cloudTemplates: DocumentTypeConfig[];
}> {
  const user = auth.currentUser;
  if (!user) {
    return { cloudDocs: [], cloudHeaders: [], cloudSignatures: [], cloudTemplates: [] };
  }

  const cloudDocs: GeneratedDocumentData[] = [];
  const cloudHeaders: OfficeHeaderProfile[] = [];
  const cloudSignatures: SignatureProfile[] = [];
  const cloudTemplates: DocumentTypeConfig[] = [];

  const docsMap = await queryOwnedCollection('documents', user.uid);
  docsMap.forEach((data) => {
    let parsedPayload: Record<string, unknown> = {};
    try {
      parsedPayload = JSON.parse(data.contentPayload || '{}');
    } catch {
      parsedPayload = {};
    }
    const createdIso =
      data.createdAt instanceof Timestamp
        ? data.createdAt.toDate().toISOString()
        : new Date().toISOString();
    const updatedIso =
      data.updatedAt instanceof Timestamp
        ? data.updatedAt.toDate().toISOString()
        : new Date().toISOString();
    const ownerUid = data.ownerUid || data.userId || user.uid;

    cloudDocs.push({
      id: data.id,
      ownerUid,
      userId: ownerUid,
      title: data.title,
      category: data.category,
      documentTypeId: data.documentTypeId,
      documentTypeName: data.documentTypeName,
      layoutStyle:
        (parsedPayload.layoutStyle as GeneratedDocumentData['layoutStyle']) || 'official_letter',
      status: data.status,
      language: (parsedPayload.language as 'bn' | 'en') || 'bn',
      banglaFont:
        typeof parsedPayload.banglaFont === 'string'
          ? parsedPayload.banglaFont
          : undefined,
      englishFont:
        typeof parsedPayload.englishFont === 'string'
          ? parsedPayload.englishFont
          : undefined,
      header: (parsedPayload.header as OfficeHeaderProfile) || DEFAULT_OFFICE_HEADERS[0],
      memoNumber: data.memoNumber,
      dateBn: data.dateBn,
      dateEn: data.dateEn,
      recipients: (parsedPayload.recipients as GeneratedDocumentData['recipients']) || [],
      subject: data.subject,
      reference: data.reference,
      salutation: (parsedPayload.salutation as string) || 'মহোদয়,',
      mainBody: (parsedPayload.mainBody as string[]) || [],
      closing: (parsedPayload.closing as string) || '',
      signature: (parsedPayload.signature as SignatureProfile) || DEFAULT_SIGNATURES[0],
      distributionHeading: (parsedPayload.distributionHeading as string) || '',
      distributionMemoText:
        typeof parsedPayload.distributionMemoText === 'string'
          ? parsedPayload.distributionMemoText
          : undefined,
      distributionDateText:
        typeof parsedPayload.distributionDateText === 'string'
          ? parsedPayload.distributionDateText
          : undefined,
      distribution: (parsedPayload.distribution as GeneratedDocumentData['distribution']) || [],
      attachments: (parsedPayload.attachments as string[]) || [],
      missingInformation: (parsedPayload.missingInformation as string[]) || [],
      validationWarnings: (parsedPayload.validationWarnings as string[]) || [],
      appliedRules: (parsedPayload.appliedRules as string[]) || [],
      rawVoiceTranscripts: (parsedPayload.rawVoiceTranscripts as Record<string, string>) || {},
      versionHistory:
        (parsedPayload.versionHistory as GeneratedDocumentData['versionHistory']) || [],
      blockLayout: Array.isArray(parsedPayload.blockLayout)
        ? (parsedPayload.blockLayout as GeneratedDocumentData['blockLayout'])
        : undefined,
      isFormatLocked: Boolean(parsedPayload.isFormatLocked),
      syncedToCloud: true,
      syncStatus: 'synced',
      lastSyncError: undefined,
      createdAt: createdIso,
      updatedAt: updatedIso,
    });
  });

  const headersMap = await queryOwnedCollection('headers', user.uid);
  headersMap.forEach((d) => {
    const ownerUid = d.ownerUid || d.userId || user.uid;
    cloudHeaders.push({
      id: d.id,
      ownerUid,
      userId: ownerUid,
      profileName: d.profileName,
      countryName: d.countryName,
      ministry: d.ministry,
      division: d.division,
      directorate: d.directorate,
      department: d.department,
      officeName: d.officeName,
      officeAddress: d.officeAddress,
      phone: d.phone,
      email: d.email,
      website: d.website,
      memoPrefix: d.memoPrefix,
      isDefault: d.isDefault,
      createdAt:
        d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
      updatedAt:
        d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
    });
  });

  const sigsMap = await queryOwnedCollection('signatures', user.uid);
  sigsMap.forEach((d) => {
    const ownerUid = d.ownerUid || d.userId || user.uid;
    cloudSignatures.push({
      id: d.id,
      ownerUid,
      userId: ownerUid,
      name: d.name,
      designation: d.designation,
      office: d.office,
      phone: d.phone,
      email: d.email,
      isDefault: d.isDefault,
      createdAt:
        d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
      updatedAt:
        d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
    });
  });

  const tplsMap = await queryOwnedCollection('templates', user.uid);
  tplsMap.forEach((d) => {
    const baseMatch = INITIAL_DOCUMENT_TYPES.find((it) => it.id === d.id);
    let ext: Record<string, any> = {};
    try {
      ext = JSON.parse(d.sampleBody || '{}');
    } catch {
      ext = { sampleBodyPrompt: d.sampleBody || '' };
    }

    cloudTemplates.push({
      id: d.id,
      nameBn: d.nameBn,
      nameEn: d.nameEn,
      category: d.category as DocumentTypeConfig['category'],
      categoryNameBn: ext.categoryNameBn || baseMatch?.categoryNameBn || d.category,
      description: d.description,
      layoutStyle: d.layoutStyle as DocumentTypeConfig['layoutStyle'],
      requiresRecipient:
        ext.requiresRecipient !== undefined
          ? Boolean(ext.requiresRecipient)
          : (baseMatch?.requiresRecipient ?? true),
      allowsMultipleRecipients:
        ext.allowsMultipleRecipients !== undefined
          ? Boolean(ext.allowsMultipleRecipients)
          : (baseMatch?.allowsMultipleRecipients ?? true),
      requiresSubject:
        ext.requiresSubject !== undefined
          ? Boolean(ext.requiresSubject)
          : (baseMatch?.requiresSubject ?? true),
      requiresReference:
        ext.requiresReference !== undefined
          ? Boolean(ext.requiresReference)
          : (baseMatch?.requiresReference ?? false),
      requiresSalutation:
        ext.requiresSalutation !== undefined
          ? Boolean(ext.requiresSalutation)
          : (baseMatch?.requiresSalutation ?? true),
      defaultSalutation:
        ext.defaultSalutation !== undefined
          ? ext.defaultSalutation
          : (baseMatch?.defaultSalutation ?? 'মহোদয়,'),
      defaultClosing:
        ext.defaultClosing !== undefined
          ? ext.defaultClosing
          : (baseMatch?.defaultClosing ?? 'আপনার অনুগত,'),
      defaultDistributionHeading:
        ext.defaultDistributionHeading !== undefined
          ? ext.defaultDistributionHeading
          : (baseMatch?.defaultDistributionHeading ??
            'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে:'),
      mandatoryFields: Array.isArray(ext.mandatoryFields)
        ? ext.mandatoryFields
        : (baseMatch?.mandatoryFields ?? ['header', 'subject', 'mainBody', 'signature']),
      optionalFields: Array.isArray(ext.optionalFields)
        ? ext.optionalFields
        : (baseMatch?.optionalFields ?? ['memoNumber', 'date', 'recipients', 'distribution']),
      draftingRules:
        ext.draftingRules ||
        baseMatch?.draftingRules ||
        'প্রমিত সরকারি পত্রের কাঠামো ও দাপ্তরিক ভাষা অনুসরণ করুন।',
      sampleSubject: d.sampleSubject || baseMatch?.sampleSubject || '',
      sampleBodyPrompt:
        ext.sampleBodyPrompt !== undefined
          ? ext.sampleBodyPrompt
          : (baseMatch?.sampleBodyPrompt ?? ''),
      isActive: Boolean(d.isActive),
      isCustom: ext.isCustom !== undefined ? Boolean(ext.isCustom) : !baseMatch,
      blockLayout: Array.isArray(ext.blockLayout) ? ext.blockLayout : undefined,
      isFormatLocked: Boolean(ext.isFormatLocked),
      formatBlueprintSteps: Array.isArray(ext.formatBlueprintSteps)
        ? ext.formatBlueprintSteps
        : undefined,
      finalizedMethod:
        ext.finalizedMethod === 'image' ||
        ext.finalizedMethod === 'blueprint' ||
        ext.finalizedMethod === 'alt_upload'
          ? ext.finalizedMethod
          : undefined,
      finalizedSummaryBn:
        typeof ext.finalizedSummaryBn === 'string'
          ? ext.finalizedSummaryBn
          : undefined,
      finalizedReferenceImageName:
        typeof ext.finalizedReferenceImageName === 'string'
          ? ext.finalizedReferenceImageName
          : undefined,
      finalizedAt:
        typeof ext.finalizedAt === 'string' ? ext.finalizedAt : undefined,
    });
  });

  return deepNormalizeNFC({ cloudDocs, cloudHeaders, cloudSignatures, cloudTemplates });
}

export function getMergedDocumentTypes(customTemplates: DocumentTypeConfig[]): DocumentTypeConfig[] {
  const customMap = new Map<string, DocumentTypeConfig>();
  customTemplates.forEach((t) => customMap.set(t.id, t));

  const mergedBuiltIns = INITIAL_DOCUMENT_TYPES.map((base) => {
    const override = customMap.get(base.id);
    if (override) {
      customMap.delete(base.id);
      return { ...base, ...override };
    }
    return base;
  });

  return [...mergedBuiltIns, ...Array.from(customMap.values())];
}
