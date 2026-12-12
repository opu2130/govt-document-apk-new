import React, { useState } from 'react';
import {
  X,
  FileDown,
  RotateCcw,
  Check,
  Loader2,
  Edit3,
  FileText,
} from 'lucide-react';
import { AppSettings, GeneratedDocumentData } from '../types';
import {
  BANGLA_FONT_OPTIONS,
  ENGLISH_FONT_OPTIONS,
  resolveDocumentFonts,
} from '../constants';
import { OfficialDocumentPreview } from './OfficialDocumentPreview';
import {
  exportDocumentToDoc,
  exportDocumentToDocx,
  getDocumentFilename,
} from '../services/exportService';

interface DocxPreviewModalProps {
  docData: GeneratedDocumentData;
  settings: AppSettings;
  onClose: () => void;
  onApplyEditsToDocument?: (
    updatedDoc: GeneratedDocumentData
  ) => void | Promise<void>;
}

function cloneDocumentData(
  doc: GeneratedDocumentData,
  settings: AppSettings
): GeneratedDocumentData {
  const resolvedFonts = resolveDocumentFonts(doc, settings);
  return {
    ...doc,
    banglaFont: resolvedFonts.banglaFont,
    englishFont: resolvedFonts.englishFont,
    header: { ...doc.header },
    signature: { ...doc.signature },
    recipients: (doc.recipients || []).map((r) => ({ ...r })),
    mainBody: [...(doc.mainBody || [])],
    attachments: [...(doc.attachments || [])],
    distribution: (doc.distribution || []).map((d) => ({ ...d })),
    blockLayout: doc.blockLayout
      ? doc.blockLayout.map((b) => ({
          ...b,
          sampleFields: b.sampleFields ? { ...b.sampleFields } : undefined,
        }))
      : undefined,
  };
}

export const DocxPreviewModal: React.FC<DocxPreviewModalProps> = ({
  docData,
  settings,
  onClose,
  onApplyEditsToDocument,
}) => {
  const [draftDoc, setDraftDoc] = useState<GeneratedDocumentData>(() =>
    cloneDocumentData(docData, settings)
  );
  const [hasEdits, setHasEdits] = useState(false);
  const [syncBackOnDownload, setSyncBackOnDownload] = useState(true);
  const [downloadingFormat, setDownloadingFormat] = useState<
    'docx' | 'doc' | null
  >(null);
  const [lastDownloadedFormat, setLastDownloadedFormat] = useState<
    'docx' | 'doc'
  >('docx');
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const isDownloading = downloadingFormat !== null;

  const handleUpdateDraft = (
    updater: (prev: GeneratedDocumentData) => GeneratedDocumentData
  ) => {
    setDraftDoc((prev) => {
      const next = updater(prev);
      return {
        ...next,
        title: next.subject || next.title,
        updatedAt: new Date().toISOString(),
      };
    });
    setHasEdits(true);
    setDownloadSuccess(false);
  };

  const handleResetEdits = () => {
    setDraftDoc(cloneDocumentData(docData, settings));
    setHasEdits(false);
    setDownloadSuccess(false);
    setDownloadError(null);
  };

  const handleDownloadFinalWordFile = async (format: 'docx' | 'doc') => {
    setDownloadingFormat(format);
    setDownloadError(null);
    setDownloadSuccess(false);
    try {
      const resolvedFonts = resolveDocumentFonts(draftDoc, settings);
      const finalDocToExport: GeneratedDocumentData = {
        ...draftDoc,
        banglaFont: resolvedFonts.banglaFont,
        englishFont: resolvedFonts.englishFont,
      };
      if (hasEdits && syncBackOnDownload && onApplyEditsToDocument) {
        await onApplyEditsToDocument(finalDocToExport);
      }
      if (format === 'doc') {
        await exportDocumentToDoc(finalDocToExport, settings);
      } else {
        await exportDocumentToDocx(finalDocToExport, settings);
      }
      setLastDownloadedFormat(format);
      setDownloadSuccess(true);
    } catch (err: any) {
      setDownloadError(
        err?.message ||
          'Word ফাইল তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const fileNamePreview = getDocumentFilename(draftDoc, settings, 'docx');
  const downloadedFileName = getDocumentFilename(
    draftDoc,
    settings,
    lastDownloadedFormat
  );
  const activeFonts = resolveDocumentFonts(draftDoc, settings);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-[2px] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="DOCX ডাউনলোড — সম্পাদনাযোগ্য A4 প্রিভিউ"
    >
      {/* Top Modal Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded">
              <Edit3 className="w-3 h-3" />
              <span>A4 প্রিভিউ → DOCX</span>
            </span>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              চূড়ান্ত DOCX ডাউনলোডের পূর্বে A4 প্রিভিউ যাচাই ও সম্পাদনা করুন
            </h2>
            {hasEdits && (
              <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded">
                সম্পাদিত
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            নিচের A4 পত্রে সরাসরি ক্লিক করে যেকোনো লেখা, তারিখ, হেডার, প্রাপক, অনুচ্ছেদ বা অংশের অবস্থান পরিবর্তন করুন। চূড়ান্ত DOCX ফাইল হুবহু এই A4 প্রিভিউ অনুসরণ করে তৈরি হবে।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-[11px]">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              বাংলা:
            </span>
            <select
              value={activeFonts.banglaFont}
              onChange={(e) =>
                handleUpdateDraft((prev) => ({
                  ...prev,
                  banglaFont: e.target.value,
                }))
              }
              className="bg-transparent font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              title="বাংলা ফন্ট পরিবর্তন করুন"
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
              value={activeFonts.englishFont}
              onChange={(e) =>
                handleUpdateDraft((prev) => ({
                  ...prev,
                  englishFont: e.target.value,
                }))
              }
              className="bg-transparent font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              title="English Font পরিবর্তন করুন"
            >
              {ENGLISH_FONT_OPTIONS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.value}
                </option>
              ))}
            </select>
          </div>

          {hasEdits && (
            <button
              type="button"
              onClick={handleResetEdits}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>রিসেট</span>
            </button>
          )}

          <button
            type="button"
            disabled={isDownloading}
            onClick={() => handleDownloadFinalWordFile('doc')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            title="Microsoft Word (.doc) ফরম্যাটে ডাউনলোড করুন"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>.DOC ডাউনলোড</span>
          </button>

          <button
            type="button"
            disabled={isDownloading}
            onClick={() => handleDownloadFinalWordFile('docx')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>
              {isDownloading
                ? 'DOCX তৈরি হচ্ছে...'
                : 'চূড়ান্ত DOCX ডাউনলোড করুন'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer"
            title="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {(downloadSuccess || downloadError) && (
        <div
          className={`px-4 sm:px-6 py-2 text-xs font-medium flex items-center justify-between shrink-0 ${
            downloadError
              ? 'bg-red-50 dark:bg-red-950/70 text-red-800 dark:text-red-200 border-b border-red-200 dark:border-red-900'
              : 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border-b border-emerald-200 dark:border-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {downloadSuccess && <Check className="w-4 h-4 text-emerald-700" />}
            <span>
              {downloadError ||
                `চূড়ান্ত ${lastDownloadedFormat.toUpperCase()} ফাইল ("${downloadedFileName}") এই A4 প্রিভিউ অনুযায়ী সফলভাবে ডাউনলোড হয়েছে।`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDownloadSuccess(false);
              setDownloadError(null);
            }}
            className="underline cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      )}

      {/* Scrollable Editable A4 Preview Canvas */}
      <div className="flex-1 overflow-y-auto bg-slate-200/90 dark:bg-slate-950 p-4 sm:p-6">
        <div className="max-w-[900px] mx-auto">
          <OfficialDocumentPreview
            docData={draftDoc}
            settings={settings}
            editable={true}
            fullInlineEdit={true}
            sheetId="docx-editable-a4-preview"
            onUpdateDocument={handleUpdateDraft}
            onUpdateBlockLayout={(nextBlocks) =>
              handleUpdateDraft((prev) => ({
                ...prev,
                blockLayout: nextBlocks,
              }))
            }
          />
        </div>
      </div>

      {/* Bottom Sticky Action Bar */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            <FileText className="w-3.5 h-3.5 text-emerald-700" />
            <span className="truncate max-w-[280px] sm:max-w-[420px]">
              ফাইলের নাম: {fileNamePreview}
            </span>
          </span>

          {onApplyEditsToDocument && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={syncBackOnDownload}
                onChange={(e) => setSyncBackOnDownload(e.target.checked)}
                className="accent-emerald-700"
              />
              <span>সম্পাদনাগুলো মূল পত্রেও সংরক্ষণ করুন</span>
            </label>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => handleDownloadFinalWordFile('doc')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            title="Microsoft Word (.doc) ফরম্যাটে ডাউনলোড করুন"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>.DOC ডাউনলোড</span>
          </button>
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => handleDownloadFinalWordFile('docx')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>
              {isDownloading
                ? 'DOCX তৈরি হচ্ছে...'
                : 'চূড়ান্ত DOCX ডাউনলোড করুন'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
