import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  FileDown,
  Printer,
  Copy,
  Check,
  Undo2,
  Redo2,
  AlertTriangle,
  Info,
  BookOpen,
  History,
  Loader2,
  Upload,
  RotateCcw,
  RefreshCw,
  Lock,
  Unlock,
  Type,
} from 'lucide-react';
import {
  DocumentTypeConfig,
  OfficeHeaderProfile,
  RecipientEntry,
  DistributionEntry,
  SignatureProfile,
  GeneratedDocumentData,
  SecretariatKnowledgeRule,
  AppSettings,
  DocumentVersionSnapshot,
  TemplateSectionBlock,
  SyncStatus,
  ReplyLetterPrefill,
} from '../types';
import {
  CATEGORY_LABELS,
  DISTRIBUTION_HEADINGS,
  AI_REVISION_COMMANDS,
  formatDatesFromGregorian,
  getFormattedCurrentDates,
  parseEnglishDateTextToDate,
  toBengaliDigits,
  toIsoDateString,
  BANGLA_FONT_OPTIONS,
  ENGLISH_FONT_OPTIONS,
  getCompositeFontFamily,
  resolveDocumentFonts,
} from '../constants';
import { VoiceTextInput } from './VoiceTextInput';
import { OfficialDocumentPreview } from './OfficialDocumentPreview';
import { EnglishDateCalendarPicker } from './EnglishDateCalendarPicker';
import { DocxPreviewModal } from './DocxPreviewModal';
import { deepNormalizeNFC } from '../utils/unicodeUtils';
import {
  parseVoiceHeaderWithAI,
  parseVoiceRecipientsWithAI,
  parseVoiceDistributionWithAI,
  parseVoiceSignatureWithAI,
  generateOfficialDocumentWithAI,
  reviseDocumentSectionWithAI,
} from '../services/aiService';
import {
  exportDocumentToPdfPrint,
  formatPlainTextDocument,
} from '../services/exportService';
import {
  getHeaderAddressLines10,
  getRenderableHeaderAddressLines,
  setHeaderAddressLineAt,
} from '../utils/templateLayoutUtils';
import { normalizeSignatureImageFile } from '../utils/imageUtils';

interface DocumentWorkspaceProps {
  initialDoc?: GeneratedDocumentData | null;
  preselectedDocType?: DocumentTypeConfig | null;
  documentTypes: DocumentTypeConfig[];
  savedHeaders: OfficeHeaderProfile[];
  savedSignatures: SignatureProfile[];
  knowledgeRules: SecretariatKnowledgeRule[];
  settings: AppSettings;
  onSaveDocument: (
    doc: GeneratedDocumentData,
    isDraft: boolean,
    options?: { localOnly?: boolean; silent?: boolean }
  ) => Promise<{ syncStatus: SyncStatus; errorMessage?: string } | void>;
  onRetrySyncDocument?: (docId: string) => Promise<void>;
  onSaveNewHeader: (header: OfficeHeaderProfile) => Promise<void>;
  onSaveNewSignature: (sig: SignatureProfile) => Promise<void>;
  onDeleteSignature: (sigId: string) => Promise<void>;
  onDuplicateDocument: (doc: GeneratedDocumentData) => void;
  onUpdateSettings?: (nextSettings: AppSettings) => Promise<void> | void;
  replyPrefill?: ReplyLetterPrefill | null;
}

const createEmptySignature = (): SignatureProfile => ({
  id: `sig_empty_${Date.now()}`,
  name: '',
  designation: '',
  office: '',
  phone: '',
  email: '',
  signatureImageDataUrl: '',
  authorizeSignatureImage: false,
  isDefault: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

export const DocumentWorkspace: React.FC<DocumentWorkspaceProps> = ({
  initialDoc,
  preselectedDocType,
  documentTypes,
  savedHeaders,
  savedSignatures,
  knowledgeRules,
  settings,
  onSaveDocument,
  onRetrySyncDocument,
  onSaveNewHeader,
  onSaveNewSignature,
  onDeleteSignature,
  onDuplicateDocument,
  onUpdateSettings,
  replyPrefill,
}) => {
  const activeDocTypes = documentTypes.filter((t) => t.isActive);
  const defaultHeader =
    savedHeaders.find((h) => h.id === settings.defaultHeaderId) ||
    savedHeaders.find((h) => h.isDefault) ||
    savedHeaders[0];
  const defaultSignature =
    savedSignatures.find((s) => s.id === settings.defaultSignatureId) ||
    savedSignatures.find((s) => s.isDefault) ||
    savedSignatures[0] ||
    createEmptySignature();

  const resolvedInitialFonts = resolveDocumentFonts(initialDoc || undefined, settings);
  const [banglaFont, setBanglaFont] = useState<string>(resolvedInitialFonts.banglaFont);
  const [englishFont, setEnglishFont] = useState<string>(resolvedInitialFonts.englishFont);
  const [fontLockFeedback, setFontLockFeedback] = useState<string | null>(null);
  const hasManualFontOverrideRef = useRef<boolean>(
    Boolean(initialDoc?.banglaFont || initialDoc?.englishFont)
  );

  // If saved/locked default font settings load asynchronously from IndexedDB
  // before the user manually picks a different font, sync the dropdowns immediately.
  useEffect(() => {
    if (hasManualFontOverrideRef.current) return;
    const resolved = resolveDocumentFonts(undefined, settings);
    setBanglaFont(resolved.banglaFont);
    setEnglishFont(resolved.englishFont);
  }, [settings.banglaFont, settings.englishFont, settings.fontFamily, settings.isFontLockedAsDefault]);

  const [selectedDocType, setSelectedDocType] = useState<DocumentTypeConfig>(
    () =>
      preselectedDocType ||
      (initialDoc
        ? activeDocTypes.find((t) => t.id === initialDoc.documentTypeId) || activeDocTypes[0]
        : activeDocTypes[0])
  );

  // Header Mode: 'prefilled' | 'custom'
  const [headerMode, setHeaderMode] = useState<'prefilled' | 'custom'>('prefilled');
  const [header, setHeader] = useState<OfficeHeaderProfile>(
    () => initialDoc?.header || defaultHeader
  );
  const [showDefaultHeaderEditor, setShowDefaultHeaderEditor] = useState<boolean>(true);
  const [defaultHeaderSaveSuccess, setDefaultHeaderSaveSuccess] = useState<boolean>(false);
  const [customHeaderVoicePrompt, setCustomHeaderVoicePrompt] = useState('');
  const [pendingCustomHeaderPreview, setPendingCustomHeaderPreview] =
    useState<Partial<OfficeHeaderProfile> | null>(null);

  // Memo & Date
  const [memoNumber, setMemoNumber] = useState<string>(
    () => initialDoc?.memoNumber || `${defaultHeader?.memoPrefix || ''}`
  );
  const [dateBn, setDateBn] = useState<string>(() => {
    if (initialDoc) return initialDoc.dateBn;
    if (settings.autoInsertCurrentDate) return getFormattedCurrentDates().dateBn;
    return '';
  });
  const [dateEn, setDateEn] = useState<string>(() => {
    if (initialDoc) return initialDoc.dateEn;
    if (settings.autoInsertCurrentDate) return getFormattedCurrentDates().dateEn;
    return '';
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() => {
    if (initialDoc?.dateEn) {
      const parsed = parseEnglishDateTextToDate(initialDoc.dateEn);
      if (parsed) return toIsoDateString(parsed);
    }
    if (settings.autoInsertCurrentDate) return getFormattedCurrentDates().isoDate;
    return '';
  });
  const [dateBnAutoSynced, setDateBnAutoSynced] = useState<boolean>(false);
  const [useCurrentDate, setUseCurrentDate] = useState<boolean>(settings.autoInsertCurrentDate);

  // Recipients
  const [recipients, setRecipients] = useState<RecipientEntry[]>(
    () =>
      initialDoc?.recipients ||
      (replyPrefill?.recipients?.length
        ? replyPrefill.recipients
        : [
            {
              id: 'rec_1',
              name: '',
              designation: '',
              office: '',
              address: '',
              additionalDetails: '',
            },
          ])
  );
  const [recipientVoicePrompt, setRecipientVoicePrompt] = useState('');
  const [recipientMissingNotice, setRecipientMissingNotice] = useState('');

  // Subject, Reference, Body Instructions & Attachments
  const [subject, setSubject] = useState<string>(
    () => initialDoc?.subject || replyPrefill?.subject || ''
  );
  const [reference, setReference] = useState<string>(
    () => initialDoc?.reference || replyPrefill?.reference || ''
  );
  const [salutation, setSalutation] = useState<string>(
    () => initialDoc?.salutation ?? selectedDocType.defaultSalutation
  );
  const [bodyInstruction, setBodyInstruction] = useState<string>(
    () => replyPrefill?.bodySeed || ''
  );
  const [mainBody, setMainBody] = useState<string[]>(() => initialDoc?.mainBody || []);
  const [closing, setClosing] = useState<string>(
    () => initialDoc?.closing ?? selectedDocType.defaultClosing
  );
  const [attachmentsText, setAttachmentsText] = useState<string>(
    () => (initialDoc?.attachments || []).join('\n')
  );

  // Distribution (অনুলিপি)
  const [distributionHeading, setDistributionHeading] = useState<string>(
    () => initialDoc?.distributionHeading || selectedDocType.defaultDistributionHeading
  );
  const [distributionMemoText, setDistributionMemoText] = useState<
    string | undefined
  >(() => initialDoc?.distributionMemoText);
  const [distributionDateText, setDistributionDateText] = useState<
    string | undefined
  >(() => initialDoc?.distributionDateText);
  const [distribution, setDistribution] = useState<DistributionEntry[]>(
    () => initialDoc?.distribution || []
  );
  const [distributionVoicePrompt, setDistributionVoicePrompt] = useState('');

  // Signature
  const [signature, setSignature] = useState<SignatureProfile>(
    () => initialDoc?.signature || defaultSignature
  );
  const [signatureVoicePrompt, setSignatureVoicePrompt] = useState('');
  const [confirmDeleteSigId, setConfirmDeleteSigId] = useState<string | null>(null);

  // Transcripts & Validation Metadata
  const [rawTranscripts, setRawTranscripts] = useState<Record<string, string>>(
    () => initialDoc?.rawVoiceTranscripts || {}
  );
  const [missingInformation, setMissingInformation] = useState<string[]>(
    () => initialDoc?.missingInformation || []
  );
  const [validationWarnings, setValidationWarnings] = useState<string[]>(
    () => initialDoc?.validationWarnings || []
  );
  const [appliedRules, setAppliedRules] = useState<string[]>(
    () => initialDoc?.appliedRules || []
  );

  // Version History (Undo/Redo)
  const [versionHistory, setVersionHistory] = useState<DocumentVersionSnapshot[]>(
    () => initialDoc?.versionHistory || []
  );
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  // UI Status
  const [activeTab, setActiveTab] = useState<'input' | 'editor' | 'preview'>('input');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [customRevisionPrompt, setCustomRevisionPrompt] = useState('');
  const [revisionTarget, setRevisionTarget] = useState<'main_body' | 'subject' | 'closing'>(
    'main_body'
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryStatusText, setRetryStatusText] = useState<string | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<(() => Promise<void>) | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [showDocxPreviewModal, setShowDocxPreviewModal] = useState(false);
  const [docId] = useState<string>(() => initialDoc?.id || `doc_${Date.now()}`);
  const [customBlockLayout, setCustomBlockLayout] = useState<
    TemplateSectionBlock[] | undefined
  >(() => initialDoc?.blockLayout || selectedDocType.blockLayout);

  // Update structural defaults when user switches document type
  const handleSelectDocumentType = (newType: DocumentTypeConfig) => {
    setSelectedDocType(newType);
    setCustomBlockLayout(newType.blockLayout);
    setSalutation(newType.defaultSalutation);
    setClosing(newType.defaultClosing);
    if (newType.defaultDistributionHeading) {
      setDistributionHeading(newType.defaultDistributionHeading);
    }
  };

  useEffect(() => {
    if (preselectedDocType) {
      handleSelectDocumentType(preselectedDocType);
    }
  }, [preselectedDocType]);

  // Ensure any finalized & saved template format changes are strictly reflected in active workspace
  useEffect(() => {
    const latestMatch = documentTypes.find((t) => t.id === selectedDocType.id);
    if (latestMatch && latestMatch !== selectedDocType) {
      setSelectedDocType(latestMatch);
      if (!initialDoc?.blockLayout || latestMatch.isFormatLocked) {
        setCustomBlockLayout(latestMatch.blockLayout);
      }
    }
  }, [documentTypes, selectedDocType, initialDoc?.blockLayout]);

  // Document save & cloud sync UI state
  const [isSaving, setIsSaving] = useState(false);
  const [docSyncStatus, setDocSyncStatus] = useState<SyncStatus>(
    initialDoc?.syncStatus || (initialDoc?.syncedToCloud ? 'synced' : 'local_only')
  );
  const [docSyncError, setDocSyncError] = useState<string | null>(
    initialDoc?.lastSyncError || null
  );

  useEffect(() => {
    setDocSyncStatus(
      initialDoc?.syncStatus || (initialDoc?.syncedToCloud ? 'synced' : 'local_only')
    );
    setDocSyncError(initialDoc?.lastSyncError || null);
  }, [initialDoc?.id, initialDoc?.syncStatus, initialDoc?.syncedToCloud, initialDoc?.lastSyncError]);

  const recordVersionSnapshot = (
    label: string,
    nextSubject: string,
    nextReference: string,
    nextBody: string[],
    nextClosing: string
  ) => {
    const snap: DocumentVersionSnapshot = {
      id: `ver_${Date.now()}`,
      timestamp: new Date().toISOString(),
      label,
      subject: nextSubject,
      reference: nextReference,
      mainBody: [...nextBody],
      closing: nextClosing,
    };
    const updated = [...versionHistory.slice(0, historyIndex + 1), snap];
    setVersionHistory(updated);
    setHistoryIndex(updated.length - 1);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prev = versionHistory[historyIndex - 1];
      setSubject(prev.subject);
      setReference(prev.reference);
      setMainBody([...prev.mainBody]);
      setClosing(prev.closing);
      setHistoryIndex(historyIndex - 1);
      setStatusMessage(`পূর্ববর্তী সংস্করণে ফিরে যাওয়া হয়েছে: ${prev.label}`);
    }
  };

  const handleRedo = () => {
    if (historyIndex < versionHistory.length - 1) {
      const next = versionHistory[historyIndex + 1];
      setSubject(next.subject);
      setReference(next.reference);
      setMainBody([...next.mainBody]);
      setClosing(next.closing);
      setHistoryIndex(historyIndex + 1);
      setStatusMessage(`পরবর্তী সংস্করণে যাওয়া হয়েছে: ${next.label}`);
    }
  };

  // Current assembled document object (NFC normalized for clean Bangla rendering)
  const currentDocumentData: GeneratedDocumentData = deepNormalizeNFC({
    id: docId,
    title: subject || selectedDocType.nameBn,
    category: selectedDocType.category,
    documentTypeId: selectedDocType.id,
    documentTypeName: selectedDocType.nameBn,
    layoutStyle: selectedDocType.layoutStyle,
    status: initialDoc?.status || 'draft',
    language: 'bn',
    banglaFont,
    englishFont,
    header,
    memoNumber,
    dateBn,
    dateEn,
    recipients: selectedDocType.requiresRecipient ? recipients : recipients.filter((r) => r.designation || r.office || r.name),
    subject,
    reference,
    salutation,
    mainBody,
    closing,
    signature,
    distributionHeading,
    distributionMemoText,
    distributionDateText,
    distribution,
    attachments: attachmentsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
    missingInformation,
    validationWarnings,
    appliedRules,
    rawVoiceTranscripts: rawTranscripts,
    versionHistory,
    blockLayout:
      customBlockLayout || selectedDocType.blockLayout || initialDoc?.blockLayout,
    isFormatLocked:
      selectedDocType.isFormatLocked ?? initialDoc?.isFormatLocked,
    createdAt: initialDoc?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  // Preserve all form values in local draft storage before every AI request
  // so no entered information is ever lost if Gemini returns 503/429/network error.
  const preserveFormValuesBeforeAiRequest = () => {
    try {
      const preservedBody =
        bodyInstruction.trim()
          ? mainBody.some((p) => p.trim())
            ? mainBody
            : [bodyInstruction.trim()]
          : mainBody;
      void onSaveDocument(
        {
          ...currentDocumentData,
          mainBody: preservedBody,
          status: 'draft',
          updatedAt: new Date().toISOString(),
        },
        true,
        { localOnly: true, silent: true }
      );
    } catch {
      // Ignore storage errors; React form state remains intact
    }
  };

  // Save draft or final document and wait for cloud sync result before reporting status
  const handleWorkspaceSave = async (isDraft: boolean) => {
    if (isSaving) return;
    setIsSaving(true);
    setDocSyncStatus('pending');
    setDocSyncError(null);
    try {
      const payload: GeneratedDocumentData = {
        ...currentDocumentData,
        status: isDraft ? 'draft' : 'final',
        updatedAt: new Date().toISOString(),
      };
      const result = await onSaveDocument(payload, isDraft);
      if (result) {
        setDocSyncStatus(result.syncStatus);
        setDocSyncError(result.errorMessage || null);
      } else {
        setDocSyncStatus('local_only');
      }
    } catch {
      setDocSyncStatus('failed');
      setDocSyncError('পত্রটি স্থানীয়ভাবে সংরক্ষিত হয়েছে, তবে ক্লাউড সিঙ্ক ব্যর্থ হয়েছে।');
    } finally {
      setIsSaving(false);
    }
  };

  const handleWorkspaceRetrySync = async () => {
    if (isSaving) return;
    if (onRetrySyncDocument) {
      setIsSaving(true);
      setDocSyncStatus('pending');
      setDocSyncError(null);
      try {
        // Save current in-memory form state first so latest edits are synced
        const result = await onSaveDocument(
          {
            ...currentDocumentData,
            updatedAt: new Date().toISOString(),
          },
          currentDocumentData.status !== 'final'
        );
        if (result) {
          setDocSyncStatus(result.syncStatus);
          setDocSyncError(result.errorMessage || null);
        }
      } finally {
        setIsSaving(false);
      }
    } else {
      await handleWorkspaceSave(currentDocumentData.status !== 'final');
    }
  };

  // AI Extract Custom Header
  const handleExtractCustomHeader = async (text: string) => {
    preserveFormValuesBeforeAiRequest();
    setRetryStatusText(null);
    try {
      const parsed = await parseVoiceHeaderWithAI(text, (_attempt, _max, msg) => {
        setRetryStatusText(msg);
      });
      setRetryStatusText(null);
      setLastFailedAction(null);
      setPendingCustomHeaderPreview(parsed);
      setStatusMessage('এআই আপনার নির্দেশনা থেকে হেডার প্রস্তুত করেছে। প্রিভিউ দেখে নিশ্চিত করুন।');
    } catch (err) {
      setRetryStatusText(null);
      setLastFailedAction(() => async () => {
        await handleExtractCustomHeader(text);
      });
      throw err;
    }
  };

  const applyPendingCustomHeader = async (saveAsProfile: boolean) => {
    if (!pendingCustomHeaderPreview) return;
    const newHeader: OfficeHeaderProfile = {
      id: `header_custom_${Date.now()}`,
      profileName:
        pendingCustomHeaderPreview.profileName ||
        pendingCustomHeaderPreview.officeName ||
        'কাস্টম অফিস হেডার',
      countryName:
        pendingCustomHeaderPreview.countryName || 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার',
      ministry: pendingCustomHeaderPreview.ministry || '',
      division: pendingCustomHeaderPreview.division || '',
      directorate: pendingCustomHeaderPreview.directorate || '',
      department: pendingCustomHeaderPreview.department || '',
      officeName: pendingCustomHeaderPreview.officeName || '',
      officeAddress: pendingCustomHeaderPreview.officeAddress || '',
      phone: pendingCustomHeaderPreview.phone || '',
      email: pendingCustomHeaderPreview.email || '',
      website: pendingCustomHeaderPreview.website || '',
      memoPrefix: pendingCustomHeaderPreview.memoPrefix || '',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setHeader(newHeader);
    if (saveAsProfile) {
      await onSaveNewHeader(newHeader);
      setStatusMessage('নতুন হেডারটি প্রয়োগ ও প্রোফাইলে সংরক্ষণ করা হয়েছে।');
    } else {
      setStatusMessage('কাস্টম হেডারটি বর্তমান পত্রে প্রয়োগ করা হয়েছে।');
    }
    setPendingCustomHeaderPreview(null);
  };

  // AI Extract Recipients
  const handleExtractRecipients = async (text: string) => {
    preserveFormValuesBeforeAiRequest();
    setRetryStatusText(null);
    try {
      const res = await parseVoiceRecipientsWithAI(text, (_attempt, _max, msg) => {
        setRetryStatusText(msg);
      });
      setRetryStatusText(null);
      setLastFailedAction(null);
      if (res.recipients && res.recipients.length > 0) {
        setRecipients(
          res.recipients.map((r, idx) => ({
            id: `rec_${Date.now()}_${idx}`,
            name: r.name || '',
            designation: r.designation || '',
            office: r.office || '',
            address: r.address || '',
            additionalDetails: r.additionalDetails || '',
          }))
        );
      }
      setRecipientMissingNotice(res.missingFieldsNotice || '');
    } catch (err) {
      setRetryStatusText(null);
      setLastFailedAction(() => async () => {
        await handleExtractRecipients(text);
      });
      throw err;
    }
  };

  // AI Extract Distribution
  const handleExtractDistribution = async (text: string) => {
    preserveFormValuesBeforeAiRequest();
    setRetryStatusText(null);
    try {
      const res = await parseVoiceDistributionWithAI(text, (_attempt, _max, msg) => {
        setRetryStatusText(msg);
      });
      setRetryStatusText(null);
      setLastFailedAction(null);
      if (res.heading) {
        setDistributionHeading(res.heading);
      }
      if (res.items && res.items.length > 0) {
        setDistribution((prev) => [
          ...prev,
          ...res.items.map((item, idx) => ({
            id: `dist_${Date.now()}_${idx}`,
            recipientText: item.recipientText,
            actionNote: item.actionNote,
          })),
        ]);
      }
    } catch (err) {
      setRetryStatusText(null);
      setLastFailedAction(() => async () => {
        await handleExtractDistribution(text);
      });
      throw err;
    }
  };

  // AI Extract Signature
  const handleExtractSignature = async (text: string) => {
    preserveFormValuesBeforeAiRequest();
    setRetryStatusText(null);
    try {
      const res = await parseVoiceSignatureWithAI(text, (_attempt, _max, msg) => {
        setRetryStatusText(msg);
      });
      setRetryStatusText(null);
      setLastFailedAction(null);
      setSignature((prev) => ({
        ...prev,
        name: res.name || prev.name,
        designation: res.designation || prev.designation,
        office: res.office || prev.office,
        phone: res.phone || prev.phone,
        email: res.email || prev.email,
      }));
    } catch (err) {
      setRetryStatusText(null);
      setLastFailedAction(() => async () => {
        await handleExtractSignature(text);
      });
      throw err;
    }
  };

  // Full Gemini Document Generation
  const handleGenerateWithGemini = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setRetryStatusText(null);

    // 1. Validate required fields before calling API
    const effectiveBodyInput = (bodyInstruction || mainBody.filter((p) => p.trim()).join('\n\n')).trim();
    if (!subject.trim() && !effectiveBodyInput) {
      setErrorMessage(
        'পত্র তৈরির পূর্বে অনুগ্রহ করে অন্তত পত্রের বিষয় (Subject) অথবা মূল বক্তব্যের নির্দেশনা প্রদান করুন।'
      );
      return;
    }

    // 2. Preserve all entered form values before initiating the AI request
    preserveFormValuesBeforeAiRequest();

    setIsGenerating(true);

    try {
      let currentDates = { dateBn, dateEn };
      if (useCurrentDate && (!dateBn || !dateEn)) {
        currentDates = getFormattedCurrentDates();
        setDateBn(currentDates.dateBn);
        setDateEn(currentDates.dateEn);
      }

      const aiResult = await generateOfficialDocumentWithAI(
        {
          documentType: selectedDocType,
          header,
          memoNumber,
          dateBn: currentDates.dateBn,
          dateEn: currentDates.dateEn,
          useCurrentDate,
          recipients,
          subjectInstruction: subject,
          bodyInstruction: effectiveBodyInput,
          referenceInstruction: reference,
          attachmentsInstruction: attachmentsText,
          distributionInstruction:
            distribution.length > 0 ? distribution : distributionVoicePrompt,
          distributionHeading,
          signature,
          knowledgeRules,
        },
        (_attempt, _max, msg) => {
          setRetryStatusText(msg);
        }
      );

      setRetryStatusText(null);
      setLastFailedAction(null);

      const nextSubject = aiResult.subject || subject;
      const nextReference = aiResult.reference || reference;
      const nextBody =
        aiResult.main_body && aiResult.main_body.length > 0
          ? aiResult.main_body
          : mainBody;
      const nextClosing =
        aiResult.closing !== undefined ? aiResult.closing : closing;

      if (aiResult.memo_number && !memoNumber) {
        setMemoNumber(aiResult.memo_number);
      }
      if (aiResult.date_bn && !dateBn && useCurrentDate) {
        setDateBn(aiResult.date_bn);
      }
      if (aiResult.date_en && !dateEn && useCurrentDate) {
        setDateEn(aiResult.date_en);
      }

      setSubject(nextSubject);
      setReference(nextReference);
      if (aiResult.salutation !== undefined) {
        setSalutation(aiResult.salutation);
      }
      setMainBody(nextBody);
      setClosing(nextClosing);

      if (aiResult.distribution_heading) {
        setDistributionHeading(aiResult.distribution_heading);
      }
      if (
        aiResult.distribution &&
        aiResult.distribution.length > 0 &&
        distribution.length === 0
      ) {
        setDistribution(
          aiResult.distribution.map((d, i) => ({
            id: `dist_ai_${Date.now()}_${i}`,
            recipientText: d.recipientText,
            actionNote: d.actionNote,
          }))
        );
      }
      if (
        aiResult.attachments &&
        aiResult.attachments.length > 0 &&
        !attachmentsText.trim()
      ) {
        setAttachmentsText(aiResult.attachments.join('\n'));
      }

      setMissingInformation(aiResult.missing_information || []);
      setValidationWarnings(aiResult.validation_warnings || []);
      setAppliedRules(aiResult.applied_rules || []);

      recordVersionSnapshot(
        'এআই খসড়া তৈরি',
        nextSubject,
        nextReference,
        nextBody,
        nextClosing
      );
      setStatusMessage('সচিবালয় নির্দেশমালা মোতাবেক দাপ্তরিক পত্রের খসড়া তৈরি সম্পন্ন হয়েছে।');
    } catch (err: unknown) {
      setRetryStatusText(null);
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
      // Save retry action so the manual Retry button can re-trigger immediately with all preserved data
      setLastFailedAction(() => async () => {
        await handleGenerateWithGemini();
      });
    } finally {
      setIsGenerating(false);
    }
  };

  // Targeted AI Section Revision (Preserves all other sections!)
  const handleRunRevisionCommand = async (commandPrompt: string, label: string) => {
    setErrorMessage(null);
    setRetryStatusText(null);
    preserveFormValuesBeforeAiRequest();
    setIsRevising(true);
    try {
      const res = await reviseDocumentSectionWithAI(
        {
          targetSection: revisionTarget,
          currentSubject: subject,
          currentText:
            revisionTarget === 'subject'
              ? subject
              : revisionTarget === 'closing'
              ? closing
              : mainBody.join('\n\n'),
          paragraphs: mainBody,
          command: commandPrompt,
          documentTypeName: selectedDocType.nameBn,
        },
        (_attempt, _max, msg) => {
          setRetryStatusText(msg);
        }
      );

      setRetryStatusText(null);
      setLastFailedAction(null);

      let nextSubject = subject;
      let nextBody = [...mainBody];
      let nextClosing = closing;

      if (revisionTarget === 'subject' && res.revisedText) {
        nextSubject = res.revisedText;
        setSubject(nextSubject);
      } else if (revisionTarget === 'closing' && res.revisedText) {
        nextClosing = res.revisedText;
        setClosing(nextClosing);
      } else if (revisionTarget === 'main_body') {
        if (res.revisedParagraphs && res.revisedParagraphs.length > 0) {
          nextBody = res.revisedParagraphs;
          setMainBody(nextBody);
        } else if (res.revisedText) {
          nextBody = res.revisedText.split('\n\n').filter(Boolean);
          setMainBody(nextBody);
        }
      }

      recordVersionSnapshot(
        `এআই পরিমার্জন (${label})`,
        nextSubject,
        reference,
        nextBody,
        nextClosing
      );
      setStatusMessage(res.explanation || `সফলভাবে পরিমার্জন করা হয়েছে: ${label}`);
    } catch (err: unknown) {
      setRetryStatusText(null);
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
      setLastFailedAction(() => async () => {
        await handleRunRevisionCommand(commandPrompt, label);
      });
    } finally {
      setIsRevising(false);
    }
  };

  const handleCopyFullDocument = async () => {
    const text = formatPlainTextDocument(currentDocumentData);
    await navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setHeader((prev) => ({
        ...prev,
        logoDataUrl: reader.result as string,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSignatureImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const normalizedDataUrl = await normalizeSignatureImageFile(file);
      setSignature((prev) => ({
        ...prev,
        signatureImageDataUrl: normalizedDataUrl,
        authorizeSignatureImage: true,
      }));
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSignature((prev) => ({
            ...prev,
            signatureImageDataUrl: reader.result as string,
            authorizeSignatureImage: true,
          }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-4">
      {/* Workspace Action Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab('input')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'input'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              ১. তথ্য ও ভয়েস ইনপুট
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'editor'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              ২. উন্নত অনুচ্ছেদ ও এআই এডিটর
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer lg:hidden ${
                activeTab === 'preview'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              ৩. A4 প্রিভিউ
            </button>
          </div>

          <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-700 pl-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded disabled:opacity-40 cursor-pointer"
              title="পূর্বাবস্থায় ফিরুন (Undo)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIndex >= versionHistory.length - 1}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded disabled:opacity-40 cursor-pointer"
              title="পুনরায় করুন (Redo)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live Sync Status Indicator */}
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border rounded-md whitespace-nowrap ${
              docSyncStatus === 'synced'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                : docSyncStatus === 'pending'
                ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
                : docSyncStatus === 'failed'
                ? 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800'
                : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
            }`}
            title={docSyncError || undefined}
          >
            {docSyncStatus === 'pending' && <Loader2 className="w-3 h-3 animate-spin" />}
            <span>
              {docSyncStatus === 'synced'
                ? 'Cloud Sync সফল'
                : docSyncStatus === 'pending'
                ? 'Sync Pending'
                : docSyncStatus === 'failed'
                ? 'Sync ব্যর্থ'
                : 'স্থানীয়ভাবে সংরক্ষিত'}
            </span>
          </span>

          {docSyncStatus === 'failed' && (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleWorkspaceRetrySync}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSaving ? 'animate-spin' : ''}`} />
              <span>Retry Sync</span>
            </button>
          )}

          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleWorkspaceSave(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>খসড়া সংরক্ষণ</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleWorkspaceSave(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>চূড়ান্ত সংরক্ষণ</span>
          </button>

          <button
            type="button"
            onClick={() => onDuplicateDocument(currentDocumentData)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>ডুপ্লিকেট</span>
          </button>

          <button
            type="button"
            onClick={handleCopyFullDocument}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedText ? 'কপি হয়েছে' : 'টেক্সট কপি'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDocxPreviewModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>DOCX ডাউনলোড</span>
          </button>

          <button
            type="button"
            onClick={exportDocumentToPdfPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF / প্রিন্ট</span>
          </button>
        </div>
      </div>

      {/* Status & Error Banners */}
      {statusMessage && (
        <div className="px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center justify-between">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-700 hover:underline ml-4 cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      )}

      {retryStatusText && (
        <div className="px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-700" />
          <span>{retryStatusText}</span>
        </div>
      )}

      {errorMessage && (
        <div className="px-4 py-2.5 text-xs font-medium text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg flex flex-wrap items-center justify-between gap-3">
          <span>{errorMessage}</span>
          <div className="flex items-center gap-2 shrink-0">
            {lastFailedAction && (
              <button
                type="button"
                disabled={isGenerating || isRevising}
                onClick={() => {
                  if (lastFailedAction) {
                    lastFailedAction();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>পুনরায় চেষ্টা করুন (Retry)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setLastFailedAction(null);
              }}
              className="text-red-700 hover:underline ml-2 cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      )}

      {/* Missing Information & Compliance Warning Alerts from Gemini */}
      {(missingInformation.length > 0 || validationWarnings.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {missingInformation.length > 0 && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold text-xs mb-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>অনুপস্থিত তথ্য (এআই কাল্পনিক তথ্য যোগ করেনি — অনুগ্রহ করে যাচাই করুন):</span>
              </div>
              <ul className="list-disc list-inside text-xs text-amber-800 dark:text-amber-300 space-y-1">
                {missingInformation.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {validationWarnings.length > 0 && (
            <div className="p-3.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-lg">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-xs mb-1.5">
                <Info className="w-4 h-4 shrink-0" />
                <span>সচিবালয় নির্দেশমালা ও মানব পর্যালোচনা নোট:</span>
              </div>
              <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1">
                {validationWarnings.map((warn, idx) => (
                  <li key={idx}>{warn}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Main Two-Column Split: Left = Input/Editor, Right = Live A4 Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Input Form OR Section Editor */}
        <div
          className={`lg:col-span-5 space-y-5 ${
            activeTab === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {activeTab === 'editor' ? (
            /* TAB 2: ADVANCED SUBJECT, PARAGRAPH & AI REVISION EDITOR */
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  বিষয় ও মূল অনুচ্ছেদ পরিমার্জন এডিটর
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  একটি নির্দিষ্ট অংশ সংশোধন করলে পত্রের অন্য সকল অংশ অপরিবর্তিত থাকবে।
                </p>
              </div>

              {/* AI One-Click Revision Commands */}
              <div className="space-y-2.5 p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    এআই পরিমার্জন লক্ষ্যবস্তু:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(['main_body', 'subject', 'closing'] as const).map((target) => (
                      <button
                        key={target}
                        type="button"
                        onClick={() => setRevisionTarget(target)}
                        className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                          revisionTarget === target
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {target === 'main_body'
                          ? 'মূল অনুচ্ছেদসমূহ'
                          : target === 'subject'
                          ? 'শুধু বিষয়'
                          : 'সমাপনী বাক্য'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {AI_REVISION_COMMANDS.map((cmd) => (
                    <button
                      key={cmd.id}
                      type="button"
                      disabled={isRevising}
                      onClick={() => handleRunRevisionCommand(cmd.prompt, cmd.label)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded hover:border-emerald-600 hover:text-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {cmd.label}
                    </button>
                  ))}
                </div>

                {/* Custom Voice/Text Revision Command */}
                <div className="pt-2">
                  <VoiceTextInput
                    label="কাস্টম সংশোধন নির্দেশ (ভয়েস বা টেক্সট)"
                    value={customRevisionPrompt}
                    onChange={setCustomRevisionPrompt}
                    multiline={false}
                    placeholder="যেমন: ২য় অনুচ্ছেদে ৩ কর্মদিবসের স্থলে ৫ কর্মদিবস করো..."
                    voiceMode={settings.voiceEnginePreference}
                    onAiExtract={async (txt) => {
                      await handleRunRevisionCommand(txt, 'কাস্টম নির্দেশ');
                      setCustomRevisionPrompt('');
                    }}
                    aiExtractLabel="নির্দেশ প্রয়োগ করুন"
                  />
                </div>
              </div>

              {/* Direct Subject & Reference Editor */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    বিষয় (Subject)
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    সূত্র / রেফারেন্স (Reference)
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="পূর্ববর্তী পত্রের স্মারক নম্বর ও তারিখ (যদি থাকে)"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              {/* Paragraph-by-Paragraph Reorderable Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    মূল পত্রের অনুচ্ছেদসমূহ ({toBengaliDigits(mainBody.length)}টি)
                  </label>
                  <button
                    type="button"
                    onClick={() => setMainBody((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>নতুন অনুচ্ছেদ যোগ করুন</span>
                  </button>
                </div>

                {mainBody.length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-300 rounded">
                    কোনো অনুচ্ছেদ নেই। উপরে &ldquo;নতুন অনুচ্ছেদ যোগ করুন&rdquo; বাটনে ক্লিক করুন।
                  </p>
                )}

                {mainBody.map((para, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        অনুচ্ছেদ {toBengaliDigits(idx + 1)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const copy = [...mainBody];
                            [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                            setMainBody(copy);
                          }}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          title="উপরে নিন"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === mainBody.length - 1}
                          onClick={() => {
                            const copy = [...mainBody];
                            [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                            setMainBody(copy);
                          }}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          title="নিচে নিন"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMainBody((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
                          title="অনুচ্ছেদ মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={4}
                      value={para}
                      onChange={(e) => {
                        const copy = [...mainBody];
                        copy[idx] = e.target.value;
                        setMainBody(copy);
                      }}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                ))}
              </div>

              {/* Salutation & Closing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    সম্ভাষণ (Salutation)
                  </label>
                  <input
                    type="text"
                    value={salutation}
                    onChange={(e) => setSalutation(e.target.value)}
                    placeholder="যেমন: মহোদয়,"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    সমাপনী সৌজন্য (Closing)
                  </label>
                  <input
                    type="text"
                    value={closing}
                    onChange={(e) => setClosing(e.target.value)}
                    placeholder="যেমন: আপনার অনুগত,"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              {/* Version History List */}
              {versionHistory.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    <History className="w-3.5 h-3.5" />
                    <span>সংস্করণ ইতিহাস (Version History)</span>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {versionHistory.map((ver, idx) => (
                      <button
                        key={ver.id}
                        type="button"
                        onClick={() => {
                          setSubject(ver.subject);
                          setReference(ver.reference);
                          setMainBody([...ver.mainBody]);
                          setClosing(ver.closing);
                          setHistoryIndex(idx);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 text-xs rounded flex items-center justify-between cursor-pointer ${
                          idx === historyIndex
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-medium'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <span>
                          {toBengaliDigits(idx + 1)}. {ver.label}
                        </span>
                        <span className="font-mono-tabular text-[11px]">
                          {new Date(ver.timestamp).toLocaleTimeString('bn-BD')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TAB 1: STRUCTURED INPUT & VOICE ENGINE */
            <div className="space-y-5">
              {replyPrefill && (
                <div className="bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-lg p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-indigo-900 dark:text-indigo-200">
                      উত্তর প্রদানের রেফারেন্স (আপলোডকৃত পত্র)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setBodyInstruction((prev) =>
                          prev
                            ? `${prev}\n\n${replyPrefill.sourceSummaryText}`
                            : replyPrefill.sourceSummaryText
                        );
                      }}
                      className="px-2 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 rounded hover:bg-indigo-100 cursor-pointer"
                    >
                      মূল বক্তব্যের নির্দেশনায় যুক্ত করুন
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                    পত্র: {replyPrefill.sourceTitle}
                    {replyPrefill.sourceMemoNumber
                      ? ` · স্মারক: ${replyPrefill.sourceMemoNumber}`
                      : ''}
                    {replyPrefill.sourceDate ? ` · তারিখ: ${replyPrefill.sourceDate}` : ''}
                  </p>
                  {replyPrefill.sourceSummaryText && (
                    <pre className="text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans bg-white/80 dark:bg-slate-900/70 border border-indigo-100 dark:border-indigo-900 rounded p-2 max-h-36 overflow-y-auto">
                      {replyPrefill.sourceSummaryText}
                    </pre>
                  )}
                </div>
              )}

              {/* FONT SELECTION: Bangla & English Fonts + Default Lock */}
              {(() => {
                const lockedBangla = settings.banglaFont || settings.fontFamily || 'Nikosh';
                const lockedEnglish = settings.englishFont || 'Times New Roman';
                const isCurrentLockedDefault = Boolean(
                  settings.isFontLockedAsDefault &&
                    lockedBangla === banglaFont &&
                    lockedEnglish === englishFont
                );

                const handleToggleDefaultLock = async () => {
                  if (!onUpdateSettings) return;
                  if (isCurrentLockedDefault) {
                    await onUpdateSettings({
                      ...settings,
                      isFontLockedAsDefault: false,
                    });
                    setFontLockFeedback(
                      'ডিফল্ট ফন্ট লক আনলক করা হয়েছে। আপনি যেকোনো সময় নতুন ডিফল্ট সেট করতে পারবেন।'
                    );
                  } else {
                    await onUpdateSettings({
                      ...settings,
                      fontFamily: banglaFont,
                      banglaFont,
                      englishFont,
                      isFontLockedAsDefault: true,
                    });
                    setFontLockFeedback(
                      `ডিফল্ট লক সংরক্ষিত: বাংলা (${banglaFont}) ও ইংরেজি (${englishFont}) পরবর্তী সকল নতুন পত্রের জন্য প্রযোজ্য হবে।`
                    );
                  }
                  window.setTimeout(() => setFontLockFeedback(null), 4000);
                };

                return (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Type className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          ফন্ট নির্বাচন (বাংলা ও ইংরেজি ফন্ট)
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isCurrentLockedDefault ? (
                          <button
                            type="button"
                            onClick={handleToggleDefaultLock}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                            title="ডিফল্ট লক আনলক করতে ক্লিক করুন (আপনি যেকোনো সময় ফন্ট পরিবর্তন করতে পারবেন)"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>ডিফল্ট লককৃত</span>
                            <span className="text-[10px] underline opacity-80 ml-0.5">
                              (আনলক)
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleToggleDefaultLock}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300 cursor-pointer"
                            title="ভবিষ্যতের সকল নতুন পত্রের জন্য এই বাংলা ও ইংরেজি ফন্ট ডিফল্ট হিসেবে লক করুন"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>ডিফল্ট হিসেবে লক করুন</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          বাংলা ফন্ট (Bangla Font)
                        </label>
                        <select
                          value={banglaFont}
                          onChange={(e) => {
                            hasManualFontOverrideRef.current = true;
                            setBanglaFont(e.target.value);
                          }}
                          className="w-full px-3 py-2 text-sm font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {BANGLA_FONT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ইংরেজি ফন্ট (English Font)
                        </label>
                        <select
                          value={englishFont}
                          onChange={(e) => {
                            hasManualFontOverrideRef.current = true;
                            setEnglishFont(e.target.value);
                          }}
                          className="w-full px-3 py-2 text-sm font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {ENGLISH_FONT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800/70 rounded border border-slate-200 dark:border-slate-700/80 text-xs">
                      <span
                        className="text-slate-800 dark:text-slate-100"
                        style={{
                          fontFamily: getCompositeFontFamily(banglaFont, englishFont),
                        }}
                      >
                        নমুনা: গণপ্রজাতন্ত্রী বাংলাদেশ সরকার | Memo No: 45.01.2026
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {settings.isFontLockedAsDefault
                          ? `সংরক্ষিত ডিফল্ট: ${lockedBangla} + ${lockedEnglish}`
                          : 'বাংলা লেখা বাংলা ফন্টে ও ইংরেজি লেখা ইংরেজি ফন্টে প্রদর্শিত হবে'}
                      </span>
                    </div>

                    {fontLockFeedback && (
                      <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded px-2.5 py-1.5">
                        {fontLockFeedback}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* STEP 1: Document Type Selection */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    ১. পত্রের ধরন নির্বাচন করুন
                  </h3>
                  <span className="text-xs text-slate-500">
                    মোট {toBengaliDigits(activeDocTypes.length)}টি ফরম্যাট
                  </span>
                </div>

                <select
                  value={selectedDocType.id}
                  onChange={(e) => {
                    const found = activeDocTypes.find((t) => t.id === e.target.value);
                    if (found) handleSelectDocumentType(found);
                  }}
                  className="w-full px-3 py-2 text-sm font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {(Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[]).map(
                    (catKey) => {
                      const items = activeDocTypes.filter((t) => t.category === catKey);
                      if (items.length === 0) return null;
                      return (
                        <optgroup key={catKey} label={CATEGORY_LABELS[catKey].nameBn}>
                          {items.map((docType) => (
                            <option key={docType.id} value={docType.id}>
                              {docType.nameBn} ({docType.nameEn})
                            </option>
                          ))}
                        </optgroup>
                      );
                    }
                  )}
                </select>

                <div className="p-2.5 bg-slate-50 dark:bg-slate-800/70 rounded text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedDocType.description}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    কাঠামো বিধি: {selectedDocType.draftingRules}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubject(selectedDocType.sampleSubject);
                      setBodyInstruction(selectedDocType.sampleBodyPrompt);
                    }}
                    className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline pt-1 inline-block cursor-pointer"
                  >
                    + এই ধরনের নমুনা বিষয় ও নির্দেশনা লোড করুন
                  </button>
                </div>
              </div>

              {/* STEP 2: Office Header Management (Mode A: Pre-filled, Mode B: Custom Voice/Text) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    ২. দাপ্তরিক হেডার ও স্মারক নম্বর
                  </h3>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                    <button
                      type="button"
                      onClick={() => setHeaderMode('prefilled')}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                        headerMode === 'prefilled'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      সংরক্ষিত হেডার
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeaderMode('custom')}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                        headerMode === 'custom'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      কাস্টম / ভয়েস হেডার
                    </button>
                  </div>
                </div>

                {headerMode === 'prefilled' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        ডিফল্ট / সংরক্ষিত অফিস হেডার নির্বাচন করুন:
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowDefaultHeaderEditor((prev) => !prev)}
                        className="px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded hover:bg-emerald-100 cursor-pointer"
                      >
                        {showDefaultHeaderEditor
                          ? 'ডিফল্ট হেডার সম্পাদনা সংক্ষিপ্ত করুন'
                          : 'ডিফল্ট হেডার সম্পাদনা করুন (১০টি ফাঁকা লাইন)'}
                      </button>
                    </div>
                    <select
                      value={header.id}
                      onChange={(e) => {
                        const found = savedHeaders.find((h) => h.id === e.target.value);
                        if (found) {
                          setHeader(found);
                          if (found.memoPrefix) setMemoNumber(found.memoPrefix);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                    >
                      {savedHeaders.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.profileName} {h.isDefault ? '(ডিফল্ট)' : ''}
                        </option>
                      ))}
                    </select>

                    {showDefaultHeaderEditor && (
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            ডিফল্ট হেডার ও ঠিকানা সম্পাদনা (ঠিকানা যোগ করার জন্য ১০টি ফাঁকা লাইন):
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await onSaveNewHeader(header);
                              setDefaultHeaderSaveSuccess(true);
                              setTimeout(() => setDefaultHeaderSaveSuccess(false), 2500);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>ডিফল্ট হেডার সংরক্ষণ করুন</span>
                          </button>
                        </div>

                        {defaultHeaderSaveSuccess && (
                          <div className="px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded">
                            ডিফল্ট হেডার ও ১০ লাইনের ঠিকানা সফলভাবে সংরক্ষিত হয়েছে।
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={header.countryName}
                            onChange={(e) =>
                              setHeader({ ...header, countryName: e.target.value })
                            }
                            placeholder="গণপ্রজাতন্ত্রী বাংলাদেশ সরকার"
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                          />
                          <input
                            type="text"
                            value={header.ministry}
                            onChange={(e) => setHeader({ ...header, ministry: e.target.value })}
                            placeholder="মন্ত্রণালয় (ঐচ্ছিক)"
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                          />
                          <input
                            type="text"
                            value={header.directorate}
                            onChange={(e) =>
                              setHeader({ ...header, directorate: e.target.value })
                            }
                            placeholder="অধিদপ্তর / পরিদপ্তর"
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                          />
                          <input
                            type="text"
                            value={header.officeName}
                            onChange={(e) =>
                              setHeader({ ...header, officeName: e.target.value })
                            }
                            placeholder="কার্যালয়ের নাম"
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        </div>

                        {/* 10 Blank Lines for Adding Address in Default Header */}
                        <div className="p-2.5 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-md space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                              ঠিকানা ও অতিরিক্ত বিবরণ (১০টি ফাঁকা লাইন)
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              পূরণকৃত লাইনগুলো পরপর প্রিভিউ ও পত্রে দেখাবে
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {getHeaderAddressLines10(header.officeAddress).map(
                              (lineText, idx) => (
                                <div key={idx} className="flex items-center gap-1.5">
                                  <span className="w-12 shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    লাইন {toBengaliDigits(idx + 1)}:
                                  </span>
                                  <input
                                    type="text"
                                    value={lineText}
                                    onChange={(e) =>
                                      setHeader({
                                        ...header,
                                        officeAddress: setHeaderAddressLineAt(
                                          header.officeAddress,
                                          idx,
                                          e.target.value
                                        ),
                                      })
                                    }
                                    placeholder={
                                      idx === 0
                                        ? 'ঠিকানা লাইন ১ (যেমন: নড়িয়া, শরীয়তপুর।)'
                                        : `ঠিকানা লাইন ${toBengaliDigits(idx + 1)} (ফাঁকা লাইন)`
                                    }
                                    className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded focus:border-emerald-600 focus:outline-none"
                                  />
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <VoiceTextInput
                      label="ভয়েস বা টেক্সটে নতুন অফিস হেডার বলুন"
                      sublabel='উদাহরণ: "গণপ্রজাতন্ত্রী বাংলাদেশ সরকার, স্বাস্থ্য অধিদপ্তর, বিভাগীয় স্বাস্থ্য পরিচালকের কার্যালয়, ঢাকা বিভাগ।"'
                      value={customHeaderVoicePrompt}
                      onChange={setCustomHeaderVoicePrompt}
                      rows={2}
                      voiceMode={settings.voiceEnginePreference}
                      onAiExtract={handleExtractCustomHeader}
                      aiExtractLabel="এআই দিয়ে হেডার সাজান"
                      originalTranscript={rawTranscripts.header}
                      onTranscriptSaved={(t) =>
                        setRawTranscripts((prev) => ({ ...prev, header: t }))
                      }
                    />

                    {/* Preview before applying custom header */}
                    {pendingCustomHeaderPreview && (
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-md space-y-2">
                        <p className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                          নতুন হেডার প্রিভিউ (নিশ্চিত করুন):
                        </p>
                        <div className="text-center text-xs bg-white dark:bg-slate-900 p-2.5 rounded border border-emerald-200">
                          <p className="font-bold">
                            {pendingCustomHeaderPreview.countryName ||
                              'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার'}
                          </p>
                          {pendingCustomHeaderPreview.ministry && (
                            <p>{pendingCustomHeaderPreview.ministry}</p>
                          )}
                          {pendingCustomHeaderPreview.directorate && (
                            <p>{pendingCustomHeaderPreview.directorate}</p>
                          )}
                          {pendingCustomHeaderPreview.officeName && (
                            <p className="font-semibold">
                              {pendingCustomHeaderPreview.officeName}
                            </p>
                          )}
                          {getRenderableHeaderAddressLines(
                            pendingCustomHeaderPreview.officeAddress
                          ).map((addrLine, idx) => (
                            <p key={idx}>{addrLine}</p>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => applyPendingCustomHeader(false)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
                          >
                            শুধু এই পত্রে প্রয়োগ করুন
                          </button>
                          <button
                            type="button"
                            onClick={() => applyPendingCustomHeader(true)}
                            className="px-2.5 py-1 text-xs font-medium text-emerald-900 bg-emerald-200 rounded hover:bg-emerald-300 cursor-pointer"
                          >
                            প্রয়োগ ও নতুন প্রোফাইল হিসেবে সেভ করুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingCustomHeaderPreview(null)}
                            className="px-2 py-1 text-xs text-slate-600 hover:underline cursor-pointer"
                          >
                            বাতিল
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <input
                        type="text"
                        value={header.countryName}
                        onChange={(e) =>
                          setHeader({ ...header, countryName: e.target.value })
                        }
                        placeholder="গণপ্রজাতন্ত্রী বাংলাদেশ সরকার"
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <input
                        type="text"
                        value={header.ministry}
                        onChange={(e) => setHeader({ ...header, ministry: e.target.value })}
                        placeholder="মন্ত্রণালয় (ঐচ্ছিক)"
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <input
                        type="text"
                        value={header.directorate}
                        onChange={(e) =>
                          setHeader({ ...header, directorate: e.target.value })
                        }
                        placeholder="অধিদপ্তর / পরিদপ্তর"
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <input
                        type="text"
                        value={header.officeName}
                        onChange={(e) =>
                          setHeader({ ...header, officeName: e.target.value })
                        }
                        placeholder="কার্যালয়ের নাম"
                        className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <div className="sm:col-span-2 p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-2">
                        <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          ঠিকানা ও অতিরিক্ত লাইন (১০টি ফাঁকা লাইন):
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {getHeaderAddressLines10(header.officeAddress).map(
                            (lineText, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <span className="w-12 shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  লাইন {toBengaliDigits(idx + 1)}:
                                </span>
                                <input
                                  type="text"
                                  value={lineText}
                                  onChange={(e) =>
                                    setHeader({
                                      ...header,
                                      officeAddress: setHeaderAddressLineAt(
                                        header.officeAddress,
                                        idx,
                                        e.target.value
                                      ),
                                    })
                                  }
                                  placeholder={
                                    idx === 0
                                      ? 'ঠিকানা লাইন ১ (যেমন: নড়িয়া, শরীয়তপুর।)'
                                      : `ঠিকানা লাইন ${toBengaliDigits(idx + 1)} (ফাঁকা লাইন)`
                                  }
                                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                                />
                              </div>
                            )
                          )}
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>লোগো আপলোড (ঐচ্ছিক)</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Memo Number & Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      স্মারক নম্বর
                    </label>
                    <input
                      type="text"
                      value={memoNumber}
                      onChange={(e) => setMemoNumber(e.target.value)}
                      placeholder="৪৫.০১.৮৬৬৫..."
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      খ্রিস্টাব্দ তারিখ (ক্যালেন্ডার)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={dateEn}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDateEn(val);
                          const parsed = parseEnglishDateTextToDate(val);
                          if (parsed) {
                            const formatted = formatDatesFromGregorian(parsed);
                            setSelectedCalendarDate(formatted.isoDate);
                            setDateBn(formatted.dateBn);
                            setDateBnAutoSynced(true);
                          }
                        }}
                        placeholder="২৭ নভেম্বর ২০২৬ খ্রি."
                        className="w-full min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <EnglishDateCalendarPicker
                        selectedIsoDate={selectedCalendarDate}
                        onSelectDate={({ dateEn: nextEn, dateBn: nextBn, isoDate }) => {
                          setSelectedCalendarDate(isoDate);
                          setDateEn(nextEn);
                          setDateBn(nextBn);
                          setDateBnAutoSynced(true);
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        বঙ্গাব্দ তারিখ
                      </label>
                      {dateBnAutoSynced && (
                        <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                          স্বয়ংক্রিয়ভাবে নির্বাচিত
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={dateBn}
                      onChange={(e) => {
                        setDateBn(e.target.value);
                        setDateBnAutoSynced(false);
                      }}
                      placeholder="১২ অগ্রহায়ণ ১৪৩৩ বঙ্গাব্দ"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCurrentDate}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUseCurrentDate(checked);
                        if (checked) {
                          const d = getFormattedCurrentDates();
                          setDateBn(d.dateBn);
                          setDateEn(d.dateEn);
                          setSelectedCalendarDate(d.isoDate);
                          setDateBnAutoSynced(true);
                        }
                      }}
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span>স্বয়ংক্রিয়ভাবে আজকের তারিখ বসান</span>
                  </label>
                </div>
              </div>

              {/* STEP 3: Recipient Information (যদি প্রযোজ্য হয়) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    ৩. প্রাপকের তথ্য (Recipient)
                  </h3>
                  {!selectedDocType.requiresRecipient && (
                    <span className="text-[11px] text-slate-500">
                      এই ধরনের পত্রে উপরে প্রাপক ঐচ্ছিক
                    </span>
                  )}
                </div>

                <VoiceTextInput
                  label="ভয়েস বা টেক্সটে প্রাপকের পরিচয় বলুন"
                  sublabel='উদাহরণ: "মহাপরিচালক, স্বাস্থ্য অধিদপ্তর, মহাখালী, ঢাকা বরাবর পত্র তৈরি করো।"'
                  value={recipientVoicePrompt}
                  onChange={setRecipientVoicePrompt}
                  rows={2}
                  voiceMode={settings.voiceEnginePreference}
                  onAiExtract={handleExtractRecipients}
                  aiExtractLabel="প্রাপকের ঘরে বসান"
                  originalTranscript={rawTranscripts.recipient}
                  onTranscriptSaved={(t) =>
                    setRawTranscripts((prev) => ({ ...prev, recipient: t }))
                  }
                />

                {recipientMissingNotice && (
                  <p className="text-xs text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                    {recipientMissingNotice}
                  </p>
                )}

                <div className="space-y-3 pt-1">
                  {recipients.map((rec, idx) => (
                    <div
                      key={rec.id}
                      className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          প্রাপক #{toBengaliDigits(idx + 1)}
                        </span>
                        {recipients.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRecipients((prev) => prev.filter((r) => r.id !== rec.id))
                            }
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            মুছুন
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={rec.designation}
                          onChange={(e) => {
                            const copy = [...recipients];
                            copy[idx] = { ...rec, designation: e.target.value };
                            setRecipients(copy);
                          }}
                          placeholder="পদবি (যেমন: মহাপরিচালক / সিভিল সার্জন)"
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                        />
                        <input
                          type="text"
                          value={rec.office}
                          onChange={(e) => {
                            const copy = [...recipients];
                            copy[idx] = { ...rec, office: e.target.value };
                            setRecipients(copy);
                          }}
                          placeholder="কার্যালয় (যেমন: স্বাস্থ্য অধিদপ্তর)"
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                        />
                        <input
                          type="text"
                          value={rec.address}
                          onChange={(e) => {
                            const copy = [...recipients];
                            copy[idx] = { ...rec, address: e.target.value };
                            setRecipients(copy);
                          }}
                          placeholder="ঠিকানা (যেমন: মহাখালী, ঢাকা।)"
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                        />
                        <input
                          type="text"
                          value={rec.name}
                          onChange={(e) => {
                            const copy = [...recipients];
                            copy[idx] = { ...rec, name: e.target.value };
                            setRecipients(copy);
                          }}
                          placeholder="ব্যক্তির নাম (আধা-সরকারি বা বিশেষ ক্ষেত্রে)"
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                        />
                      </div>
                    </div>
                  ))}

                  {selectedDocType.allowsMultipleRecipients && (
                    <button
                      type="button"
                      onClick={() =>
                        setRecipients((prev) => [
                          ...prev,
                          {
                            id: `rec_${Date.now()}`,
                            name: '',
                            designation: '',
                            office: '',
                            address: '',
                            additionalDetails: '',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>একাধিক প্রাপক যোগ করুন</span>
                    </button>
                  )}
                </div>
              </div>

              {/* STEP 4: Subject, Reference & Main Body Instructions */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  ৪. বিষয়, সূত্র ও মূল বক্তব্যের নির্দেশনা
                </h3>

                <VoiceTextInput
                  label="বিষয় (Subject)"
                  value={subject}
                  onChange={setSubject}
                  multiline={false}
                  placeholder="পত্রের বিষয় বলুন বা লিখুন (অথবা মূল বক্তব্য বললে এআই নিজেই বিষয় তৈরি করবে)"
                  voiceMode={settings.voiceEnginePreference}
                  originalTranscript={rawTranscripts.subject}
                  onTranscriptSaved={(t) =>
                    setRawTranscripts((prev) => ({ ...prev, subject: t }))
                  }
                />

                <VoiceTextInput
                  label="সূত্র / রেফারেন্স (যদি থাকে)"
                  value={reference}
                  onChange={setReference}
                  multiline={false}
                  placeholder="যেমন: স্মারক নং ৪৫.০১... তারিখ: ১০/১১/২০২৬ খ্রি."
                  voiceMode={settings.voiceEnginePreference}
                />

                <VoiceTextInput
                  label="মূল পত্রের নির্দেশনা (স্বাভাবিক বাংলায় বলুন বা লিখুন)"
                  sublabel="আপনাকে দাপ্তরিক পরিভাষা জানতে হবে না — আপনার কথাগুলো সাধারণ বাংলায় বলুন, Gemini AI সচিবালয় নির্দেশমালা মোতাবেক দাপ্তরিক পত্রে রূপান্তর করবে।"
                  value={bodyInstruction}
                  onChange={setBodyInstruction}
                  rows={4}
                  required
                  placeholder="উদাহরণ: আমাদের হাসপাতালের জরুরি বিভাগে ২টি ইসিজি মেশিন নষ্ট হয়ে গেছে। দ্রুত নতুন মেশিন সরবরাহের জন্য মহাপরিচালক বরাবর অনুরোধ পত্র তৈরি করো..."
                  voiceMode={settings.voiceEnginePreference}
                  originalTranscript={rawTranscripts.body}
                  onTranscriptSaved={(t) =>
                    setRawTranscripts((prev) => ({ ...prev, body: t }))
                  }
                />

                <VoiceTextInput
                  label="সংযুক্তি (Attachments - প্রতি লাইনে একটি)"
                  value={attachmentsText}
                  onChange={setAttachmentsText}
                  rows={2}
                  placeholder="যেমন: ১. চাহিদাপত্রের ছক (০২ পাতা)"
                  voiceMode={settings.voiceEnginePreference}
                />
              </div>

              {/* STEP 5: Copy / Distribution (অনুলিপি ও বিতরণ) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  ৫. অনুলিপি ও বিতরণ ব্যবস্থাপনা
                </h3>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    অনুলিপির শিরোনাম নির্বাচন করুন:
                  </label>
                  <select
                    value={distributionHeading}
                    onChange={(e) => setDistributionHeading(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {DISTRIBUTION_HEADINGS.map((h, i) => (
                      <option key={i} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <VoiceTextInput
                  label="ভয়েস বা টেক্সটে অনুলিপি প্রাপকদের নাম বলুন"
                  sublabel='উদাহরণ: "অনুলিপি যাবে সিভিল সার্জন শরীয়তপুর, বিভাগীয় স্বাস্থ্য পরিচালকের কার্যালয় ঢাকা এবং অফিস কপি।"'
                  value={distributionVoicePrompt}
                  onChange={setDistributionVoicePrompt}
                  rows={2}
                  voiceMode={settings.voiceEnginePreference}
                  onAiExtract={handleExtractDistribution}
                  aiExtractLabel="অনুলিপি তালিকা তৈরি করুন"
                  originalTranscript={rawTranscripts.distribution}
                  onTranscriptSaved={(t) =>
                    setRawTranscripts((prev) => ({ ...prev, distribution: t }))
                  }
                />

                <div className="space-y-2 pt-1">
                  {distribution.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/50 p-2 rounded border border-slate-200 dark:border-slate-700"
                    >
                      <span className="text-xs font-bold text-slate-500 w-5">
                        {toBengaliDigits(idx + 1)}।
                      </span>
                      <input
                        type="text"
                        value={item.recipientText}
                        onChange={(e) => {
                          const copy = [...distribution];
                          copy[idx] = { ...item, recipientText: e.target.value };
                          setDistribution(copy);
                        }}
                        placeholder="প্রাপকের পদবি, কার্যালয় ও ঠিকানা"
                        className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <input
                        type="text"
                        value={item.actionNote}
                        onChange={(e) => {
                          const copy = [...distribution];
                          copy[idx] = { ...item, actionNote: e.target.value };
                          setDistribution(copy);
                        }}
                        placeholder="সদয় অবগতির জন্য"
                        className="w-32 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const copy = [...distribution];
                          [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                          setDistribution(copy);
                        }}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === distribution.length - 1}
                        onClick={() => {
                          const copy = [...distribution];
                          [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                          setDistribution(copy);
                        }}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDistribution((prev) => prev.filter((d) => d.id !== item.id))
                        }
                        className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setDistribution((prev) => [
                        ...prev,
                        {
                          id: `dist_${Date.now()}`,
                          recipientText: '',
                          actionNote: 'সদয় অবগতির জন্য',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>নতুন অনুলিপি প্রাপক যোগ করুন</span>
                  </button>
                </div>
              </div>

              {/* STEP 6: Signature Management */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    ৬. স্বাক্ষরকারীর তথ্য (Signature)
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {savedSignatures.length > 0 && (
                      <select
                        value={
                          savedSignatures.some((s) => s.id === signature.id)
                            ? signature.id
                            : ''
                        }
                        onChange={(e) => {
                          setConfirmDeleteSigId(null);
                          const found = savedSignatures.find((s) => s.id === e.target.value);
                          if (found) setSignature(found);
                        }}
                        className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded max-w-[220px]"
                      >
                        {!savedSignatures.some((s) => s.id === signature.id) && (
                          <option value="">কাস্টম / ফাঁকা স্বাক্ষর</option>
                        )}
                        {savedSignatures.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name || 'নামহীন স্বাক্ষর'}{' '}
                            {s.designation ? `(${s.designation})` : ''}
                          </option>
                        ))}
                      </select>
                    )}

                    {savedSignatures.some((s) => s.id === signature.id) &&
                      (confirmDeleteSigId === signature.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const idToDelete = signature.id;
                              const remaining = savedSignatures.filter(
                                (s) => s.id !== idToDelete
                              );
                              setConfirmDeleteSigId(null);
                              await onDeleteSignature(idToDelete);
                              setSignature(remaining[0] || createEmptySignature());
                            }}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                          >
                            নিশ্চিত মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSigId(null)}
                            className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                          >
                            বাতিল
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSigId(signature.id)}
                          title="নির্বাচিত সংরক্ষিত স্বাক্ষর প্রোফাইল মুছে ফেলুন"
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded hover:bg-red-100 dark:hover:bg-red-950/70 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>মুছুন</span>
                        </button>
                      ))}
                  </div>
                </div>

                <VoiceTextInput
                  label="ভয়েস নির্দেশনায় স্বাক্ষর পরিবর্তন করুন"
                  sublabel='উদাহরণ: "শেষে আমার নাম ডা. রাশেদ, পদবি মেডিকেল অফিসার এবং অফিসের নাম বসাও।"'
                  value={signatureVoicePrompt}
                  onChange={setSignatureVoicePrompt}
                  rows={2}
                  voiceMode={settings.voiceEnginePreference}
                  onAiExtract={handleExtractSignature}
                  aiExtractLabel="স্বাক্ষরে বসান"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={signature.name}
                    onChange={(e) => setSignature({ ...signature, name: e.target.value })}
                    placeholder="স্বাক্ষরকারীর নাম"
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="text"
                    value={signature.designation}
                    onChange={(e) =>
                      setSignature({ ...signature, designation: e.target.value })
                    }
                    placeholder="পদবি"
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="text"
                    value={signature.office}
                    onChange={(e) => setSignature({ ...signature, office: e.target.value })}
                    placeholder="কার্যালয়ের নাম ও স্থান"
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="text"
                    value={signature.phone}
                    onChange={(e) => setSignature({ ...signature, phone: e.target.value })}
                    placeholder="ফোন / মোবাইল"
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-300 dark:border-slate-700 rounded cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>
                        {signature.signatureImageDataUrl
                          ? 'হাতে লেখা স্বাক্ষরের ছবি পরিবর্তন করুন'
                          : 'হাতে লেখা স্বাক্ষরের ছবি আপলোড করুন'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSignatureImageUpload}
                        className="hidden"
                      />
                    </label>
                    {signature.signatureImageDataUrl && (
                      <div className="flex flex-wrap items-center gap-2.5 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700">
                        <img
                          src={signature.signatureImageDataUrl}
                          alt="আপলোডকৃত স্বাক্ষর"
                          className="h-8 max-w-[110px] object-contain bg-white rounded border border-slate-200 px-1"
                        />
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={signature.authorizeSignatureImage !== false}
                            onChange={(e) =>
                              setSignature({
                                ...signature,
                                authorizeSignatureImage: e.target.checked,
                              })
                            }
                            className="accent-emerald-700"
                          />
                          <span>প্রেরকের নামের উপরে স্বাক্ষরের ছবি দেখান</span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setSignature({
                              ...signature,
                              signatureImageDataUrl: '',
                              authorizeSignatureImage: false,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>ছবি মুছুন</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteSigId(null);
                        setSignature(createEmptySignature());
                      }}
                      className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400 font-medium hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>তথ্য মুছুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const newSig: SignatureProfile = {
                          ...signature,
                          id: `sig_${Date.now()}`,
                          createdAt: new Date().toISOString(),
                          updatedAt: new Date().toISOString(),
                        };
                        setSignature(newSig);
                        onSaveNewSignature(newSig);
                      }}
                      className="text-xs text-emerald-700 dark:text-emerald-400 font-medium hover:underline cursor-pointer"
                    >
                      + স্বাক্ষর প্রোফাইল হিসেবে সংরক্ষণ করুন
                    </button>
                  </div>
                </div>
              </div>

              {/* PRIMARY GENERATE BUTTON */}
              <button
                type="button"
                onClick={handleGenerateWithGemini}
                disabled={isGenerating}
                className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm rounded-lg shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>সচিবালয় নির্দেশমালা মোতাবেক পত্র তৈরি হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>Gemini AI দিয়ে সম্পূর্ণ দাপ্তরিক পত্র তৈরি করুন</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Realistic A4 Official Document Preview */}
        <div
          className={`lg:col-span-7 space-y-3 ${
            activeTab === 'preview' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                সরাসরি সম্পাদনাযোগ্য A4 প্রিভিউ
              </span>
              <span>·</span>
              <span>{selectedDocType.nameBn}</span>
              <span>·</span>
              <span>সরাসরি প্রিভিউর লেখায় ক্লিক করেও সম্পাদনা করতে পারবেন</span>
            </div>

            {appliedRules.length > 0 && (
              <div className="flex items-center gap-1 text-xs text-emerald-800 dark:text-emerald-300">
                <BookOpen className="w-3.5 h-3.5" />
                <span>প্রয়োগকৃত বিধি: {appliedRules.join(', ')}</span>
              </div>
            )}
          </div>

          <div className="overflow-x-auto pb-8">
            <OfficialDocumentPreview
              docData={currentDocumentData}
              settings={settings}
              editable={true}
              onUpdateField={(field, val) => {
                if (field === 'memoNumber') setMemoNumber(val);
                if (field === 'subject') setSubject(val);
                if (field === 'reference') setReference(val);
              }}
              onUpdateParagraph={(idx, newText) => {
                const copy = [...mainBody];
                copy[idx] = newText;
                setMainBody(copy);
              }}
              onUpdateBlockLayout={(nextBlocks) =>
                setCustomBlockLayout(nextBlocks)
              }
            />
          </div>
        </div>
      </div>

      {/* Editable A4 DOCX Preview Modal */}
      {showDocxPreviewModal && (
        <DocxPreviewModal
          docData={currentDocumentData}
          settings={settings}
          onClose={() => setShowDocxPreviewModal(false)}
          onApplyEditsToDocument={(updatedDoc) => {
            setHeader(updatedDoc.header);
            setMemoNumber(updatedDoc.memoNumber);
            setDateBn(updatedDoc.dateBn);
            setDateEn(updatedDoc.dateEn);
            setRecipients(updatedDoc.recipients);
            setSubject(updatedDoc.subject);
            setReference(updatedDoc.reference);
            setSalutation(updatedDoc.salutation);
            setMainBody(updatedDoc.mainBody);
            setClosing(updatedDoc.closing);
            setAttachmentsText((updatedDoc.attachments || []).join('\n'));
            setDistributionHeading(updatedDoc.distributionHeading);
            setDistributionMemoText(updatedDoc.distributionMemoText);
            setDistributionDateText(updatedDoc.distributionDateText);
            setDistribution(updatedDoc.distribution);
            setSignature(updatedDoc.signature);
            if (updatedDoc.banglaFont) {
              setBanglaFont(updatedDoc.banglaFont);
            }
            if (updatedDoc.englishFont) {
              setEnglishFont(updatedDoc.englishFont);
            }
            if (updatedDoc.blockLayout) {
              setCustomBlockLayout(updatedDoc.blockLayout);
            }
          }}
        />
      )}
    </div>
  );
};
