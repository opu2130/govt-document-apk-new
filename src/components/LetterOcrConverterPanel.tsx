import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  FileDown,
  Printer,
  Copy,
  Check,
  Loader2,
  Reply,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  RefreshCw,
  Edit3,
  Eye,
  Trash2,
  CheckSquare,
  Square,
  FolderPlus,
} from 'lucide-react';
import {
  AppSettings,
  GeneratedDocumentData,
  OcrConvertedLetterResult,
  OfficeHeaderProfile,
  ReplyLetterPrefill,
  SignatureProfile,
} from '../types';
import {
  BANGLA_FONT_OPTIONS,
  ENGLISH_FONT_OPTIONS,
  resolveDocumentFonts,
  toBengaliDigits,
} from '../constants';
import { ocrConvertLetterWithAI } from '../services/aiService';
import {
  exportDocumentToDoc,
  exportDocumentToDocx,
  exportDocumentToPdfPrint,
  formatPlainTextDocument,
} from '../services/exportService';
import { deepNormalizeNFC, normalizeBanglaNFC } from '../utils/unicodeUtils';
import { OfficialDocumentPreview } from './OfficialDocumentPreview';
import { DocxPreviewModal } from './DocxPreviewModal';

interface LetterOcrConverterPanelProps {
  settings: AppSettings;
  onReplyToLetter: (prefill: ReplyLetterPrefill) => void;
  onOpenConvertedInWorkspace: (doc: GeneratedDocumentData) => void;
}

interface UploadedFileInfo {
  name: string;
  size: number;
  mimeType: string;
  base64: string;
  dataUrl: string;
  isImage: boolean;
  isPdf: boolean;
}

type CopyablePartKey =
  | 'reply_reference'
  | 'reply_subject'
  | 'sender_as_recipient'
  | 'header'
  | 'memo_date'
  | 'subject'
  | 'reference'
  | 'recipients'
  | 'main_body_all'
  | 'signature'
  | 'attachments'
  | 'distribution'
  | 'raw_text';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ফাইলটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${toBengaliDigits(bytes)} B`;
  if (bytes < 1024 * 1024) return `${toBengaliDigits(Math.round(bytes / 1024))} KB`;
  return `${toBengaliDigits((bytes / (1024 * 1024)).toFixed(1))} MB`;
}

function buildGeneratedDocFromOcr(
  ocr: OcrConvertedLetterResult,
  settings: AppSettings
): GeneratedDocumentData {
  const resolvedFonts = resolveDocumentFonts(undefined, settings);
  const nowIso = new Date().toISOString();

  const ocrHeader: OfficeHeaderProfile = {
    id: `ocr_hdr_${Date.now()}`,
    profileName: ocr.header.officeName || ocr.header.ministry || 'OCR অফিস হেডার',
    countryName: ocr.header.countryName || '',
    ministry: ocr.header.ministry || '',
    division: ocr.header.division || '',
    directorate: ocr.header.directorate || '',
    department: ocr.header.department || '',
    officeName: ocr.header.officeName || '',
    officeAddress: ocr.header.officeAddress || '',
    phone: ocr.header.phone || '',
    email: ocr.header.email || '',
    website: ocr.header.website || '',
    memoPrefix: '',
    isDefault: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const ocrSignature: SignatureProfile = {
    id: `ocr_sig_${Date.now()}`,
    name: ocr.signature.name || '',
    designation: ocr.signature.designation || '',
    office: ocr.signature.office || '',
    phone: ocr.signature.phone || '',
    email: ocr.signature.email || '',
    isDefault: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return deepNormalizeNFC({
    id: `doc_ocr_${Date.now()}`,
    title: ocr.subject || ocr.detectedDocumentTypeName || 'OCR রূপান্তরিত পত্র',
    category: 'A_GENERAL_CORRESPONDENCE',
    documentTypeId: 'gov_letter',
    documentTypeName: ocr.detectedDocumentTypeName || 'সরকারি পত্র',
    layoutStyle: ocr.layoutStyle || 'official_letter',
    status: 'draft',
    language: ocr.detectedLanguage || 'bn',
    banglaFont: resolvedFonts.banglaFont,
    englishFont: resolvedFonts.englishFont,
    header: ocrHeader,
    memoNumber: ocr.memoNumber || '',
    dateBn: ocr.dateBn || '',
    dateEn: ocr.dateEn || '',
    recipients: (ocr.recipients || []).map((r, idx) => ({
      id: `ocr_rec_${idx}_${Date.now()}`,
      name: r.name || '',
      designation: r.designation || '',
      office: r.office || '',
      address: r.address || '',
      additionalDetails: r.additionalDetails || '',
    })),
    subject: ocr.subject || '',
    reference: ocr.reference || '',
    salutation: ocr.salutation || '',
    mainBody:
      ocr.mainBody && ocr.mainBody.length > 0
        ? ocr.mainBody
        : ocr.rawOcrText
        ? [ocr.rawOcrText]
        : [],
    closing: ocr.closing || '',
    signature: ocrSignature,
    distributionHeading:
      ocr.distributionHeading ||
      (ocr.distribution && ocr.distribution.length > 0
        ? 'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো:'
        : ''),
    distribution: (ocr.distribution || []).map((d, idx) => ({
      id: `ocr_dist_${idx}_${Date.now()}`,
      recipientText: d.recipientText || '',
      actionNote: d.actionNote || '',
    })),
    attachments: ocr.attachments || [],
    missingInformation: [],
    validationWarnings: [],
    appliedRules: ['AI OCR দ্বারা রূপান্তরিত ও সম্পাদনাযোগ্য'],
    versionHistory: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export const LetterOcrConverterPanel: React.FC<LetterOcrConverterPanelProps> = ({
  settings,
  onReplyToLetter,
  onOpenConvertedInWorkspace,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFile, setUploadedFile] = useState<UploadedFileInfo | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [retryNotice, setRetryNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [ocrMeta, setOcrMeta] = useState<{
    rawOcrText: string;
    suggestedReplyReference: string;
    suggestedReplySubject: string;
    keyPointsSummary: string[];
    extractedFromFormat?: string;
    modelUsed?: string;
  } | null>(null);

  const [convertedDoc, setConvertedDoc] = useState<GeneratedDocumentData | null>(null);
  const [editModeTab, setEditModeTab] = useState<'a4_editable' | 'form_fields' | 'raw_text'>(
    'a4_editable'
  );
  const [showDocxModal, setShowDocxModal] = useState(false);
  const [isExporting, setIsExporting] = useState<'doc' | 'docx' | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);

  // Copy & Multi-select Parts State
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedPartKeys, setSelectedPartKeys] = useState<Set<string>>(new Set());

  const handleFileSelected = async (file: File) => {
    setErrorMsg(null);
    setExportStatusMsg(null);
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('ফাইলের আকার ২০ মেগাবাইটের কম হতে হবে। অনুগ্রহ করে ছোট বা কমপ্রেস করা ফাইল আপলোড করুন।');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const lowerName = file.name.toLowerCase();
      const mime = file.type || '';
      const isImage =
        mime.startsWith('image/') ||
        /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(lowerName);
      const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(lowerName);

      setUploadedFile({
        name: file.name,
        size: file.size,
        mimeType: mime,
        base64,
        dataUrl,
        isImage,
        isPdf,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'ফাইল লোড করতে সমস্যা হয়েছে।');
    }
  };

  const handleRunOcrGenerate = async () => {
    if (!uploadedFile) {
      setErrorMsg('প্রথমে JPG, PNG, PDF, DOC, DOCX বা অন্য কোনো ফরম্যাটের একটি পত্র আপলোড করুন।');
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    setRetryNotice(null);
    setExportStatusMsg(null);

    try {
      const result = await ocrConvertLetterWithAI(
        {
          fileBase64: uploadedFile.base64,
          mimeType: uploadedFile.mimeType,
          fileName: uploadedFile.name,
        },
        (_attempt, _max, statusBn) => setRetryNotice(statusBn)
      );

      const editableDoc = buildGeneratedDocFromOcr(result, settings);
      setConvertedDoc(editableDoc);
      setOcrMeta({
        rawOcrText: normalizeBanglaNFC(result.rawOcrText),
        suggestedReplyReference: normalizeBanglaNFC(result.suggestedReplyReference),
        suggestedReplySubject: normalizeBanglaNFC(result.suggestedReplySubject),
        keyPointsSummary: (result.keyPointsSummary || []).map((k) =>
          normalizeBanglaNFC(k)
        ),
        extractedFromFormat: result.extractedFromFormat,
        modelUsed: result.modelUsed,
      });
      setSelectedPartKeys(new Set(['reply_reference', 'subject', 'main_body_all']));
      setEditModeTab('a4_editable');
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'এআই দিয়ে পত্রটি OCR ও রূপান্তর করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setIsProcessing(false);
      setRetryNotice(null);
    }
  };

  const copyToClipboard = async (text: string, id: string) => {
    const clean = normalizeBanglaNFC(text).trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = clean;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    }
  };

  const partTextMap = useMemo(() => {
    if (!convertedDoc) return null;
    const h = convertedDoc.header;
    const sig = convertedDoc.signature;

    const headerText = [
      h.countryName,
      h.ministry,
      h.division,
      h.directorate,
      h.department,
      h.officeName,
      h.officeAddress,
      h.phone ? `ফোন: ${h.phone}` : '',
      h.email ? `ইমেইল: ${h.email}` : '',
      h.website,
    ]
      .filter(Boolean)
      .join('\n');

    const memoDateText = [
      convertedDoc.memoNumber ? `স্মারক নং: ${convertedDoc.memoNumber}` : '',
      convertedDoc.dateBn ? `তারিখ (বাংলা): ${convertedDoc.dateBn}` : '',
      convertedDoc.dateEn ? `তারিখ (ইংরেজি): ${convertedDoc.dateEn}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const autoReplyRef =
      ocrMeta?.suggestedReplyReference ||
      [
        h.officeName || sig.office || 'প্রেরক কার্যালয়',
        convertedDoc.dateEn || convertedDoc.dateBn
          ? `-এর ${convertedDoc.dateEn || convertedDoc.dateBn} তারিখের`
          : '',
        convertedDoc.memoNumber ? `${convertedDoc.memoNumber} নং স্মারক।` : 'পত্র।',
      ]
        .filter(Boolean)
        .join(' ');

    const autoReplySubject =
      ocrMeta?.suggestedReplySubject ||
      (convertedDoc.subject ? `${convertedDoc.subject} প্রসঙ্গে।` : '');

    const senderAsRecipientText = [
      sig.name,
      sig.designation || 'সংশ্লিষ্ট কর্মকর্তা',
      sig.office || h.officeName,
      h.officeAddress,
    ]
      .filter(Boolean)
      .join('\n');

    const recipientsText = convertedDoc.recipients
      .map((r) =>
        [r.name, r.designation, r.office, r.address, r.additionalDetails]
          .filter(Boolean)
          .join('\n')
      )
      .filter(Boolean)
      .join('\n\n');

    const mainBodyAllText = convertedDoc.mainBody.join('\n\n');

    const signatureText = [
      convertedDoc.closing,
      sig.name ? `(${sig.name})` : '',
      sig.designation,
      sig.office,
      sig.phone ? `ফোন: ${sig.phone}` : '',
      sig.email ? `ইমেইল: ${sig.email}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const attachmentsText = convertedDoc.attachments
      .map((a, idx) => `${toBengaliDigits(idx + 1)}. ${a}`)
      .join('\n');

    const distributionText =
      convertedDoc.distribution.length > 0
        ? [
            convertedDoc.distributionHeading,
            ...convertedDoc.distribution.map(
              (d, idx) =>
                `${toBengaliDigits(idx + 1)}। ${d.recipientText}${
                  d.actionNote ? ` — (${d.actionNote})` : ''
                }`
            ),
          ]
            .filter(Boolean)
            .join('\n')
        : '';

    const map: Record<CopyablePartKey, { label: string; text: string }> = {
      reply_reference: {
        label: 'উত্তরের জন্য প্রস্তুত সূত্র (Reference)',
        text: autoReplyRef,
      },
      reply_subject: {
        label: 'উত্তরের জন্য প্রস্তাবিত বিষয়',
        text: autoReplySubject,
      },
      sender_as_recipient: {
        label: 'প্রেরকের ঠিকানা (উত্তর পত্রের প্রাপক হিসেবে)',
        text: senderAsRecipientText,
      },
      header: { label: 'মূল পত্রের অফিস হেডার', text: headerText },
      memo_date: { label: 'স্মারক নম্বর ও তারিখ', text: memoDateText },
      subject: { label: 'মূল পত্রের বিষয়', text: convertedDoc.subject },
      reference: { label: 'মূল পত্রের সূত্র', text: convertedDoc.reference },
      recipients: { label: 'মূল পত্রের প্রাপক', text: recipientsText },
      main_body_all: { label: 'সম্পূর্ণ মূল বক্তব্য', text: mainBodyAllText },
      signature: { label: 'স্বাক্ষর ও প্রেরক বিবরণ', text: signatureText },
      attachments: { label: 'সংযুক্তি তালিকা', text: attachmentsText },
      distribution: { label: 'অনুলিপি তালিকা', text: distributionText },
      raw_text: { label: 'সম্পূর্ণ OCR টেক্সট', text: ocrMeta?.rawOcrText || '' },
    };

    return map;
  }, [convertedDoc, ocrMeta]);

  const togglePartSelection = (key: string) => {
    setSelectedPartKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCopySelectedParts = async () => {
    if (!partTextMap || !convertedDoc) return;
    const chunks: string[] = [];
    (Object.keys(partTextMap) as CopyablePartKey[]).forEach((key) => {
      if (selectedPartKeys.has(key) && partTextMap[key].text.trim()) {
        chunks.push(`[${partTextMap[key].label}]\n${partTextMap[key].text.trim()}`);
      }
    });
    convertedDoc.mainBody.forEach((p, idx) => {
      const k = `para_${idx}`;
      if (selectedPartKeys.has(k) && p.trim()) {
        chunks.push(`[অনুচ্ছেদ ${toBengaliDigits(idx + 1)}]\n${p.trim()}`);
      }
    });
    if (chunks.length > 0) {
      await copyToClipboard(chunks.join('\n\n'), 'copy_selected_bundle');
    }
  };

  const handleTriggerDownload = async (format: 'doc' | 'docx') => {
    if (!convertedDoc) return;
    setIsExporting(format);
    setExportStatusMsg(null);
    try {
      if (format === 'doc') {
        await exportDocumentToDoc(convertedDoc, settings);
        setExportStatusMsg('সম্পাদিত পত্রটি .DOC (MS Word) ফরম্যাটে সফলভাবে ডাউনলোড হয়েছে।');
      } else {
        await exportDocumentToDocx(convertedDoc, settings);
        setExportStatusMsg('সম্পাদিত পত্রটি .DOCX ফরম্যাটে সফলভাবে ডাউনলোড হয়েছে।');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'ফাইল ডাউনলোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsExporting(null);
    }
  };

  const handleCreateReplyFromConverted = () => {
    if (!convertedDoc || !partTextMap) return;
    const h = convertedDoc.header;
    const sig = convertedDoc.signature;

    const replyPrefill: ReplyLetterPrefill = {
      id: `reply_${Date.now()}`,
      subject: partTextMap.reply_subject.text || convertedDoc.subject,
      reference: partTextMap.reply_reference.text,
      recipients: [
        {
          id: `reply_rec_${Date.now()}`,
          name: sig.name || '',
          designation: sig.designation || '',
          office: sig.office || h.officeName || h.directorate || h.ministry || '',
          address: h.officeAddress || '',
          additionalDetails: [
            sig.phone ? `ফোন: ${sig.phone}` : '',
            sig.email ? `ইমেইল: ${sig.email}` : '',
          ]
            .filter(Boolean)
            .join(', '),
        },
      ],
      bodySeed: convertedDoc.memoNumber || convertedDoc.dateEn || convertedDoc.dateBn
        ? `উপর্যুক্ত বিষয় ও সূত্রোক্ত পত্রের (${convertedDoc.dateEn || convertedDoc.dateBn || ''} তারিখের ${convertedDoc.memoNumber || ''} নং স্মারক) প্রেক্ষিতে নির্দেশক্রমে জানানো যাচ্ছে যে, `
        : `উপর্যুক্ত বিষয়ের প্রেক্ষিতে জানানো যাচ্ছে যে, `,
      sourceSummaryText: [
        ocrMeta?.keyPointsSummary?.length
          ? `মূল পত্রের সারসংক্ষেপ:\n- ${ocrMeta.keyPointsSummary.join('\n- ')}`
          : '',
        convertedDoc.mainBody.length > 0
          ? `মূল পত্রের বক্তব্য:\n${convertedDoc.mainBody.join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      sourceTitle: convertedDoc.subject || convertedDoc.documentTypeName,
      sourceMemoNumber: convertedDoc.memoNumber,
      sourceDate: convertedDoc.dateEn || convertedDoc.dateBn,
    };

    onReplyToLetter(replyPrefill);
  };

  const resolvedFonts = convertedDoc
    ? resolveDocumentFonts(convertedDoc, settings)
    : resolveDocumentFonts(undefined, settings);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded">
              AI OCR রূপান্তর
            </span>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              অসম্পাদনাযোগ্য পত্র আপলোড ও সম্পাদনাযোগ্য রূপান্তর (JPG / PDF / DOC / DOCX)
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            যেকোনো স্ক্যান করা ছবি (JPG/PNG), PDF, Word (.doc/.docx), RTF বা টেক্সট পত্র আপলোড করে এআই OCR-এর মাধ্যমে পূর্ণ সম্পাদনাযোগ্য রূপে আনুন, DOC/PDF ডাউনলোড করুন অথবা অংশবিশেষ কপি করে উত্তর পত্র লিখুন।
          </p>
        </div>

        {convertedDoc && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateReplyFromConverted}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md cursor-pointer"
            >
              <Reply className="w-3.5 h-3.5" />
              <span>এই পত্রের উত্তর তৈরি করুন</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenConvertedInWorkspace(convertedDoc)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>মূল এডিটরে খুলুন ও সেভ করুন</span>
            </button>
          </div>
        )}
      </div>

      {/* Step 1: Upload & Generate Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void handleFileSelected(dropped);
          }}
          className={`border-2 border-dashed rounded-lg p-6 transition-colors ${
            isDragging
              ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.pdf,.doc,.docx,.rtf,.txt,.html,.htm,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/html,application/rtf"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) void handleFileSelected(chosen);
              e.target.value = '';
            }}
            className="hidden"
          />

          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-lg bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center shrink-0 text-emerald-700 dark:text-emerald-300">
                <Upload className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  পত্রের ফাইল আপলোড করুন (ড্র্যাগ করে ছাড়ুন অথবা ব্রাউজ করুন)
                </p>
                <p className="text-xs text-slate-500">
                  সমর্থিত ফরম্যাট: JPG, JPEG, PNG, WEBP, PDF, DOC, DOCX, RTF, HTML, TXT (সর্বোচ্চ ২০ MB)
                </p>
                {uploadedFile && (
                  <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-medium text-slate-800 dark:text-slate-200">
                      {uploadedFile.isImage ? (
                        <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                      ) : uploadedFile.isPdf ? (
                        <FileText className="w-3.5 h-3.5 text-red-600" />
                      ) : (
                        <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                      )}
                      <span className="max-w-[260px] truncate">{uploadedFile.name}</span>
                      <span className="text-slate-400">({formatBytes(uploadedFile.size)})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedFile(null);
                        setErrorMsg(null);
                      }}
                      className="inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>সরিয়ে দিন</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadedFile ? 'অন্য ফাইল বাছুন' : 'ফাইল নির্বাচন করুন'}</span>
              </button>

              <button
                type="button"
                disabled={!uploadedFile || isProcessing}
                onClick={handleRunOcrGenerate}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {isProcessing
                    ? 'AI OCR রূপান্তর চলছে...'
                    : 'Generate — সম্পাদনাযোগ্য রূপান্তর করুন'}
                </span>
              </button>
            </div>
          </div>

          {/* Preview of Uploaded Image/PDF before or alongside conversion */}
          {uploadedFile && uploadedFile.isImage && (
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center gap-4">
              <img
                src={uploadedFile.dataUrl}
                alt={uploadedFile.name}
                className="max-h-36 rounded border border-slate-300 dark:border-slate-700 bg-white object-contain"
              />
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  আপলোডকৃত ছবির প্রিভিউ প্রস্তুত
                </p>
                <p>
                  "Generate" বাটনে ক্লিক করলে এআই ছবিটি পড়ে বাংলা ও ইংরেজি সব অংশ আলাদা করে সম্পাদনাযোগ্য করে দেবে।
                </p>
              </div>
            </div>
          )}
        </div>

        {retryNotice && (
          <div className="px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-md flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>{retryNotice}</span>
          </div>
        )}

        {errorMsg && (
          <div className="px-4 py-3 text-xs font-medium text-red-900 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-md flex flex-wrap items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {uploadedFile && (
              <button
                type="button"
                onClick={handleRunOcrGenerate}
                disabled={isProcessing}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>পুনরায় চেষ্টা করুন</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Step 2: Converted Editable Letter + Copy Parts & Reply Workspace */}
      {convertedDoc && partTextMap && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT 7 COLS: Editable Letter + DOC/DOCX/PDF Download Bar Under It */}
          <div className="xl:col-span-7 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
              {/* Top Controls for Editable View & Fonts */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditModeTab('a4_editable')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      editModeTab === 'a4_editable'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>A4 প্রিভিউ এডিটর</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditModeTab('form_fields')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      editModeTab === 'form_fields'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>ফরম ফিল্ড এডিট</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditModeTab('raw_text')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      editModeTab === 'raw_text'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>মূল OCR টেক্সট</span>
                  </button>
                </div>

                {/* Font Selectors */}
                <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-[11px]">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    বাংলা:
                  </span>
                  <select
                    value={resolvedFonts.banglaFont}
                    onChange={(e) =>
                      setConvertedDoc((prev) =>
                        prev ? { ...prev, banglaFont: e.target.value } : prev
                      )
                    }
                    className="bg-transparent font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {BANGLA_FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.value}
                      </option>
                    ))}
                  </select>
                  <span className="text-slate-300 dark:text-slate-600">|</span>
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    English:
                  </span>
                  <select
                    value={resolvedFonts.englishFont}
                    onChange={(e) =>
                      setConvertedDoc((prev) =>
                        prev ? { ...prev, englishFont: e.target.value } : prev
                      )
                    }
                    className="bg-transparent font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {ENGLISH_FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.value}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {ocrMeta?.extractedFromFormat && (
                <p className="text-[11px] text-slate-500">
                  উৎস ফরম্যাট: <strong className="text-slate-700 dark:text-slate-300">{ocrMeta.extractedFromFormat}</strong> · পত্রে সরাসরি ক্লিক করে যেকোনো লেখা পরিবর্তন করুন।
                </p>
              )}

              {/* View Mode 1: Interactive Editable A4 Sheet */}
              {editModeTab === 'a4_editable' && (
                <div className="bg-slate-200/70 dark:bg-slate-950 p-3 sm:p-4 rounded-lg overflow-x-auto">
                  <OfficialDocumentPreview
                    docData={convertedDoc}
                    settings={settings}
                    editable={true}
                    fullInlineEdit={true}
                    sheetId="printable-official-document"
                    onUpdateDocument={(updater) =>
                      setConvertedDoc((prev) => (prev ? updater(prev) : prev))
                    }
                    onUpdateBlockLayout={(nextBlocks) =>
                      setConvertedDoc((prev) =>
                        prev ? { ...prev, blockLayout: nextBlocks } : prev
                      )
                    }
                  />
                </div>
              )}

              {/* View Mode 2: Structured Form Fields Editor */}
              {editModeTab === 'form_fields' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        পত্রের ধরন / শিরোনাম
                      </label>
                      <input
                        type="text"
                        value={convertedDoc.documentTypeName}
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev ? { ...prev, documentTypeName: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        স্মারক নম্বর
                      </label>
                      <input
                        type="text"
                        value={convertedDoc.memoNumber}
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev ? { ...prev, memoNumber: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        তারিখ (বাংলা)
                      </label>
                      <input
                        type="text"
                        value={convertedDoc.dateBn}
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev ? { ...prev, dateBn: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        তারিখ (ইংরেজি)
                      </label>
                      <input
                        type="text"
                        value={convertedDoc.dateEn}
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev ? { ...prev, dateEn: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        মন্ত্রণালয় / বিভাগ / অফিস হেডার
                      </label>
                      <input
                        type="text"
                        value={convertedDoc.header.officeName}
                        placeholder="অফিসের নাম"
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  header: { ...prev.header, officeName: e.target.value },
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md mb-2"
                      />
                      <input
                        type="text"
                        value={convertedDoc.header.officeAddress}
                        placeholder="অফিসের ঠিকানা"
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  header: { ...prev.header, officeAddress: e.target.value },
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        স্বাক্ষরকারী (নাম ও পদবি)
                      </label>
                      <input
                        type="text"
                        value={convertedDoc.signature.name}
                        placeholder="স্বাক্ষরকারীর নাম"
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  signature: { ...prev.signature, name: e.target.value },
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md mb-2"
                      />
                      <input
                        type="text"
                        value={convertedDoc.signature.designation}
                        placeholder="স্বাক্ষরকারীর পদবি"
                        onChange={(e) =>
                          setConvertedDoc((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  signature: {
                                    ...prev.signature,
                                    designation: e.target.value,
                                  },
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      বিষয়
                    </label>
                    <input
                      type="text"
                      value={convertedDoc.subject}
                      onChange={(e) =>
                        setConvertedDoc((prev) =>
                          prev
                            ? {
                                ...prev,
                                subject: e.target.value,
                                title: e.target.value || prev.title,
                              }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      সূত্র
                    </label>
                    <input
                      type="text"
                      value={convertedDoc.reference}
                      onChange={(e) =>
                        setConvertedDoc((prev) =>
                          prev ? { ...prev, reference: e.target.value } : prev
                        )
                      }
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      মূল বক্তব্য (প্রতি প্যারা আলাদা লাইনে / ফাঁকা লাইন দিয়ে)
                    </label>
                    <textarea
                      rows={8}
                      value={convertedDoc.mainBody.join('\n\n')}
                      onChange={(e) =>
                        setConvertedDoc((prev) =>
                          prev
                            ? {
                                ...prev,
                                mainBody: e.target.value
                                  .split(/\n{2,}/)
                                  .map((p) => p.trim())
                                  .filter(Boolean),
                              }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md leading-relaxed"
                    />
                  </div>
                </div>
              )}

              {/* View Mode 3: Full Raw OCR Text Editor */}
              {editModeTab === 'raw_text' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      সম্পূর্ণ OCR উদ্ধারকৃত টেক্সট (সরাসরি সম্পাদনা ও কপিযোগ্য)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(
                          ocrMeta?.rawOcrText || formatPlainTextDocument(convertedDoc),
                          'raw_ocr_btn'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded cursor-pointer"
                    >
                      {copiedId === 'raw_ocr_btn' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>কপি হয়েছে</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>সব কপি করুন</span>
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={16}
                    value={ocrMeta?.rawOcrText || ''}
                    onChange={(e) =>
                      setOcrMeta((prev) =>
                        prev ? { ...prev, rawOcrText: e.target.value } : prev
                      )
                    }
                    className="w-full px-3.5 py-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md leading-relaxed font-bengali-serif"
                  />
                </div>
              )}

              {/* Download Options Directly Under the Converted Editable Letter */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  সম্পাদিত পত্রটি ডাউনলোড করুন:
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={() => handleTriggerDownload('doc')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {isExporting === 'doc' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5" />
                    )}
                    <span>DOC ডাউনলোড (.doc)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={() => setShowDocxModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>DOCX প্রিভিউ ও ডাউনলোড</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (editModeTab !== 'a4_editable') {
                        setEditModeTab('a4_editable');
                        setTimeout(() => exportDocumentToPdfPrint(), 150);
                      } else {
                        exportDocumentToPdfPrint();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>PDF ডাউনলোড / প্রিন্ট</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        formatPlainTextDocument(convertedDoc),
                        'copy_formatted_all'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 rounded-md cursor-pointer"
                  >
                    {copiedId === 'copy_formatted_all' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === 'copy_formatted_all' ? 'কপি হয়েছে' : 'পূর্ণ টেক্সট কপি'}</span>
                  </button>
                </div>
              </div>

              {exportStatusMsg && (
                <div className="px-3 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md">
                  {exportStatusMsg}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT 5 COLS: Copy Individual Letter Parts & Reply Builder */}
          <div className="xl:col-span-5 space-y-4">
            {/* Key Points & Quick Reply Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    পত্রের অংশ কপি ও উত্তর তৈরির টুলস
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    যেকোনো অংশ আলাদাভাবে কপি করুন অথবা একাধিক অংশ টিক দিয়ে একসাথে কপি করুন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopySelectedParts}
                  disabled={selectedPartKeys.size === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                >
                  {copiedId === 'copy_selected_bundle' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedId === 'copy_selected_bundle'
                      ? 'নির্বাচিত অংশ কপি হয়েছে!'
                      : `নির্বাচিত কপি (${toBengaliDigits(selectedPartKeys.size)})`}
                  </span>
                </button>
              </div>

              {ocrMeta && ocrMeta.keyPointsSummary.length > 0 && (
                <div className="p-3 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 rounded-md space-y-1.5">
                  <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    পত্রের মূল বক্তব্যের সারসংক্ষেপ:
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {ocrMeta.keyPointsSummary.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Ready-to-use Reply Helpers + Every Letter Part */}
              <div className="space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
                {(
                  [
                    'reply_reference',
                    'reply_subject',
                    'sender_as_recipient',
                    'memo_date',
                    'subject',
                    'reference',
                    'header',
                    'recipients',
                  ] as CopyablePartKey[]
                ).map((partKey) => {
                  const item = partTextMap[partKey];
                  if (!item.text.trim()) return null;
                  const isChecked = selectedPartKeys.has(partKey);
                  return (
                    <div
                      key={partKey}
                      className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => togglePartSelection(partKey)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer text-left"
                        >
                          {isChecked ? (
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span>{item.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(item.text, `part_${partKey}`)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 rounded cursor-pointer shrink-0"
                        >
                          {copiedId === `part_${partKey}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" />
                              <span className="text-emerald-700">কপি</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>কপি</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                        {item.text}
                      </p>
                    </div>
                  );
                })}

                {/* Individual Paragraphs of Main Body */}
                {convertedDoc.mainBody.length > 0 && (
                  <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => togglePartSelection('main_body_all')}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        {selectedPartKeys.has('main_body_all') ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span>মূল বক্তব্য (সকল অনুচ্ছেদ)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(
                            partTextMap.main_body_all.text,
                            'part_main_body_all'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        {copiedId === 'part_main_body_all' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" />
                            <span className="text-emerald-700">কপি</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>সব অনুচ্ছেদ কপি</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-2">
                      {convertedDoc.mainBody.map((para, idx) => {
                        const paraKey = `para_${idx}`;
                        return (
                          <div
                            key={paraKey}
                            className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => togglePartSelection(paraKey)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 cursor-pointer"
                              >
                                {selectedPartKeys.has(paraKey) ? (
                                  <CheckSquare className="w-3 h-3 text-emerald-700" />
                                ) : (
                                  <Square className="w-3 h-3 text-slate-400" />
                                )}
                                <span>অনুচ্ছেদ {toBengaliDigits(idx + 1)}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(para, paraKey)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded cursor-pointer"
                              >
                                {copiedId === paraKey ? (
                                  <Check className="w-3 h-3 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copiedId === paraKey ? 'কপি' : 'কপি'}</span>
                              </button>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                              {para}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(['signature', 'attachments', 'distribution'] as CopyablePartKey[]).map(
                  (partKey) => {
                    const item = partTextMap[partKey];
                    if (!item.text.trim()) return null;
                    const isChecked = selectedPartKeys.has(partKey);
                    return (
                      <div
                        key={partKey}
                        className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => togglePartSelection(partKey)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer text-left"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>{item.label}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(item.text, `part_${partKey}`)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 rounded cursor-pointer shrink-0"
                          >
                            {copiedId === `part_${partKey}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                <span className="text-emerald-700">কপি</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>কপি</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                          {item.text}
                        </p>
                      </div>
                    );
                  }
                )}
              </div>

              <button
                type="button"
                onClick={handleCreateReplyFromConverted}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md cursor-pointer"
              >
                <Reply className="w-4 h-4" />
                <span>প্রাপক ও সূত্রসহ সরাসরি উত্তর পত্র তৈরি করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showDocxModal && convertedDoc && (
        <DocxPreviewModal
          docData={convertedDoc}
          settings={settings}
          onClose={() => setShowDocxModal(false)}
          onApplyEditsToDocument={(updated) => setConvertedDoc(updated)}
        />
      )}
    </div>
  );
};
