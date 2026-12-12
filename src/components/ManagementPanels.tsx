import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  Check,
  Edit3,
  BookOpen,
  Settings as SettingsIcon,
  HelpCircle,
  Building2,
  FileText,
  Upload,
  Eye,
  Save,
  RotateCcw,
  X,
  Layers,
  Lock,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Image as ImageIcon,
  FileUp,
} from 'lucide-react';
import {
  OfficeHeaderProfile,
  SignatureProfile,
  DocumentTypeConfig,
  SecretariatKnowledgeRule,
  AppSettings,
  DocumentCategoryCode,
  DocumentLayoutStyle,
  FormatBlueprintStep,
} from '../types';
import {
  CATEGORY_LABELS,
  INITIAL_DOCUMENT_TYPES,
  toBengaliDigits,
  BANGLA_FONT_OPTIONS,
  ENGLISH_FONT_OPTIONS,
  resolveDocumentFonts,
} from '../constants';
import {
  A4TemplateLayoutEditor,
  FinalizedTemplateA4Preview,
  TemplateCreationMethod,
} from './A4TemplateLayoutEditor';
import {
  compileBlueprintStepsToBlocks,
  getHeaderAddressLines10,
  getRenderableHeaderAddressLines,
  setHeaderAddressLineAt,
} from '../utils/templateLayoutUtils';
import { normalizeSignatureImageFile } from '../utils/imageUtils';

/* 1. MY OFFICE HEADERS & SIGNATURES MANAGER */
export const OfficeHeadersManager: React.FC<{
  headers: OfficeHeaderProfile[];
  signatures: SignatureProfile[];
  onSaveHeader: (h: OfficeHeaderProfile) => Promise<void>;
  onDeleteHeader: (id: string) => Promise<void>;
  onSetDefaultHeader: (id: string) => Promise<void>;
  onSaveSignature: (s: SignatureProfile) => Promise<void>;
  onDeleteSignature: (id: string) => Promise<void>;
  onSetDefaultSignature: (id: string) => Promise<void>;
}> = ({
  headers,
  signatures,
  onSaveHeader,
  onDeleteHeader,
  onSetDefaultHeader,
  onSaveSignature,
  onDeleteSignature,
  onSetDefaultSignature,
}) => {
  const [editingHeader, setEditingHeader] = useState<OfficeHeaderProfile | null>(null);
  const [editingSig, setEditingSig] = useState<SignatureProfile | null>(null);

  const startNewHeader = () => {
    setEditingHeader({
      id: `header_${Date.now()}`,
      profileName: '',
      countryName: 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার',
      ministry: '',
      division: '',
      directorate: '',
      department: '',
      officeName: '',
      officeAddress: '',
      phone: '',
      email: '',
      website: '',
      memoPrefix: '',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const startNewSig = () => {
    setEditingSig({
      id: `sig_${Date.now()}`,
      name: '',
      designation: '',
      office: '',
      phone: '',
      email: '',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-8">
      {/* Office Headers Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              আমার অফিস হেডার ও প্রোফাইলসমূহ (My Office Headers)
            </h2>
            <p className="text-xs text-slate-500">
              একাধিক কার্যালয়ের হেডার সংরক্ষণ, সম্পাদনা, ডুপ্লিকেট এবং ডিফল্ট হিসেবে নির্ধারণ করুন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const defaultH = headers.find((h) => h.isDefault) || headers[0];
                if (defaultH) setEditingHeader({ ...defaultH });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 rounded-md cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>ডিফল্ট হেডার সম্পাদনা করুন (১০টি ফাঁকা লাইন)</span>
            </button>
            <button
              type="button"
              onClick={startNewHeader}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন অফিস হেডার তৈরি করুন</span>
            </button>
          </div>
        </div>

        {editingHeader && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              অফিস হেডার প্রোফাইল সম্পাদনা
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">প্রোফাইলের নাম *</label>
                <input
                  type="text"
                  value={editingHeader.profileName}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, profileName: e.target.value })
                  }
                  placeholder="যেমন: নড়িয়া উপজেলা স্বাস্থ্য কমপ্লেক্স"
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">রাষ্ট্রের নাম</label>
                <input
                  type="text"
                  value={editingHeader.countryName}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, countryName: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">মন্ত্রণালয়</label>
                <input
                  type="text"
                  value={editingHeader.ministry}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, ministry: e.target.value })
                  }
                  placeholder="স্বাস্থ্য ও পরিবার কল্যাণ মন্ত্রণালয়"
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">বিভাগ (Division)</label>
                <input
                  type="text"
                  value={editingHeader.division}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, division: e.target.value })
                  }
                  placeholder="স্বাস্থ্য সেবা বিভাগ"
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">অধিদপ্তর / পরিদপ্তর</label>
                <input
                  type="text"
                  value={editingHeader.directorate}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, directorate: e.target.value })
                  }
                  placeholder="স্বাস্থ্য অধিদপ্তর"
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">দপ্তর / শাখা</label>
                <input
                  type="text"
                  value={editingHeader.department}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, department: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">কার্যালয়ের নাম *</label>
                <input
                  type="text"
                  value={editingHeader.officeName}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, officeName: e.target.value })
                  }
                  placeholder="নড়িয়া উপজেলা স্বাস্থ্য কমপ্লেক্স"
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">ডিফল্ট স্মারক প্রিফিক্স</label>
                <input
                  type="text"
                  value={editingHeader.memoPrefix}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, memoPrefix: e.target.value })
                  }
                  placeholder="৪৫.০১.৮৬৬৫.০০০..."
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">ফোন</label>
                <input
                  type="text"
                  value={editingHeader.phone}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, phone: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">ইমেইল</label>
                <input
                  type="text"
                  value={editingHeader.email}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, email: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">ওয়েবসাইট</label>
                <input
                  type="text"
                  value={editingHeader.website}
                  onChange={(e) =>
                    setEditingHeader({ ...editingHeader, website: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
            </div>

            {/* 10 Blank Lines for Adding Address & Extra Header Lines */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  ঠিকানা ও অতিরিক্ত হেডার লাইনসমূহ (১০টি ফাঁকা লাইন — প্রতিটি লাইন পত্রে আলাদা লাইনে প্রদর্শিত হবে):
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setEditingHeader({ ...editingHeader, officeAddress: '' })
                  }
                  className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  ১০টি লাইনই ফাঁকা করুন
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {getHeaderAddressLines10(editingHeader.officeAddress).map(
                  (lineVal, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 w-14 shrink-0">
                        লাইন {toBengaliDigits(idx + 1)}:
                      </span>
                      <input
                        type="text"
                        value={lineVal}
                        onChange={(e) =>
                          setEditingHeader({
                            ...editingHeader,
                            officeAddress: setHeaderAddressLineAt(
                              editingHeader.officeAddress,
                              idx,
                              e.target.value
                            ),
                          })
                        }
                        placeholder={`ঠিকানা / হেডার লাইন ${toBengaliDigits(idx + 1)} লিখুন...`}
                        className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                    </div>
                  )
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const finalHeader = {
                    ...editingHeader,
                    profileName:
                      editingHeader.profileName || editingHeader.officeName || 'অফিস প্রোফাইল',
                    updatedAt: new Date().toISOString(),
                  };
                  await onSaveHeader(finalHeader);
                  setEditingHeader(null);
                }}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
              >
                সংরক্ষণ করুন
              </button>
              <button
                type="button"
                onClick={() => setEditingHeader(null)}
                className="px-3 py-1.5 text-xs text-slate-600 bg-slate-200 rounded hover:bg-slate-300 cursor-pointer"
              >
                বাতিল
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {headers.map((h) => (
            <div
              key={h.id}
              className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {h.profileName}
                  </span>
                  {h.isDefault && (
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      ডিফল্ট হেডার
                    </span>
                  )}
                </div>
                <div className="text-center p-3 bg-slate-50 dark:bg-slate-800/50 rounded border border-slate-200 dark:border-slate-700 text-xs space-y-0.5">
                  <p className="font-bold">{h.countryName}</p>
                  {h.ministry && <p>{h.ministry}</p>}
                  {h.division && <p>{h.division}</p>}
                  {h.directorate && <p>{h.directorate}</p>}
                  {h.department && <p>{h.department}</p>}
                  <p className="font-semibold">{h.officeName}</p>
                  {getRenderableHeaderAddressLines(h.officeAddress).map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingHeader(h)}
                    className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-emerald-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>সম্পাদনা</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveHeader({
                        ...h,
                        id: `header_copy_${Date.now()}`,
                        profileName: `${h.profileName} (কপি)`,
                        isDefault: false,
                      })
                    }
                    className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-emerald-700 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>ডুপ্লিকেট</span>
                  </button>
                  {!h.isDefault && (
                    <button
                      type="button"
                      onClick={() => onSetDefaultHeader(h.id)}
                      className="inline-flex items-center gap-1 text-emerald-700 hover:underline cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ডিফল্ট করুন</span>
                    </button>
                  )}
                </div>
                {headers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteHeader(h.id)}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    মুছুন
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Saved Signature Profiles Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              সংরক্ষিত স্বাক্ষর প্রোফাইলসমূহ (Saved Signatures)
            </h2>
            <p className="text-xs text-slate-500">
              পত্রের নিচে স্বাক্ষরের জন্য কর্মকর্তার নাম, পদবি ও কার্যালয়ের প্রোফাইল সংরক্ষণ করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={startNewSig}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 rounded-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন স্বাক্ষর প্রোফাইল</span>
          </button>
        </div>

        {editingSig && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                value={editingSig.name}
                onChange={(e) => setEditingSig({ ...editingSig, name: e.target.value })}
                placeholder="কর্মকর্তার নাম"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
              <input
                type="text"
                value={editingSig.designation}
                onChange={(e) =>
                  setEditingSig({ ...editingSig, designation: e.target.value })
                }
                placeholder="পদবি"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
              <input
                type="text"
                value={editingSig.office}
                onChange={(e) => setEditingSig({ ...editingSig, office: e.target.value })}
                placeholder="কার্যালয় ও জেলা"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
              <input
                type="text"
                value={editingSig.phone}
                onChange={(e) => setEditingSig({ ...editingSig, phone: e.target.value })}
                placeholder="ফোন নম্বর"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
              <input
                type="text"
                value={editingSig.email}
                onChange={(e) => setEditingSig({ ...editingSig, email: e.target.value })}
                placeholder="ইমেইল"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded cursor-pointer hover:bg-emerald-50">
                <Upload className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  {editingSig.signatureImageDataUrl
                    ? 'হাতে লেখা স্বাক্ষরের ছবি পরিবর্তন করুন'
                    : 'হাতে লেখা স্বাক্ষরের ছবি আপলোড করুন'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const normalized = await normalizeSignatureImageFile(file);
                    setEditingSig({
                      ...editingSig,
                      signatureImageDataUrl: normalized,
                      authorizeSignatureImage: true,
                    });
                  }}
                />
              </label>

              {editingSig.signatureImageDataUrl && (
                <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700">
                  <img
                    src={editingSig.signatureImageDataUrl}
                    alt="হাতে লেখা স্বাক্ষর"
                    className="h-9 max-w-[120px] object-contain"
                  />
                  <label className="inline-flex items-center gap-1 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingSig.authorizeSignatureImage !== false}
                      onChange={(e) =>
                        setEditingSig({
                          ...editingSig,
                          authorizeSignatureImage: e.target.checked,
                        })
                      }
                      className="accent-emerald-700"
                    />
                    <span>পত্রে প্রদর্শন করুন</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSig({
                        ...editingSig,
                        signatureImageDataUrl: '',
                        authorizeSignatureImage: false,
                      })
                    }
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    মুছুন
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onSaveSignature({
                    ...editingSig,
                    updatedAt: new Date().toISOString(),
                  });
                  setEditingSig(null);
                }}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded cursor-pointer"
              >
                সংরক্ষণ করুন
              </button>
              <button
                type="button"
                onClick={() => setEditingSig(null)}
                className="px-3 py-1.5 text-xs text-slate-600 bg-slate-200 rounded cursor-pointer"
              >
                বাতিল
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {signatures.map((s) => (
            <div
              key={s.id}
              className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2"
            >
              <div className="text-center p-3 bg-slate-50 dark:bg-slate-800/40 rounded text-xs">
                {s.signatureImageDataUrl && s.authorizeSignatureImage !== false && (
                  <img
                    src={s.signatureImageDataUrl}
                    alt="হাতে লেখা স্বাক্ষর"
                    className="h-10 max-w-[140px] object-contain mx-auto mb-1"
                  />
                )}
                <p className="font-bold">({s.name})</p>
                <p>{s.designation}</p>
                <p>{s.office}</p>
                {s.phone && <p>ফোন: {s.phone}</p>}
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSig(s)}
                    className="text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    সম্পাদনা
                  </button>
                  {!s.isDefault && (
                    <button
                      type="button"
                      onClick={() => onSetDefaultSignature(s.id)}
                      className="text-emerald-700 hover:underline cursor-pointer"
                    >
                      ডিফল্ট করুন
                    </button>
                  )}
                </div>
                {signatures.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteSignature(s.id)}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    মুছুন
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const LAYOUT_STYLE_METADATA: Record<
  DocumentLayoutStyle,
  {
    labelBn: string;
    labelEn: string;
    secretariatRef: string;
    howCreatedSummary: string;
    structuralSteps: { step: string; title: string; detail: string }[];
  }
> = {
  official_letter: {
    labelBn: 'সরকারি পত্র লেআউট (Official Letter)',
    labelEn: 'Official Letter Layout',
    secretariatRef: 'সচিবালয় নির্দেশমালা ২০১৪ — নির্দেশনা ৮৩ ও ৮৪',
    howCreatedSummary:
      'এক দপ্তর হতে অন্য দপ্তরে আনুষ্ঠানিক পত্রযোগাযোগের প্রমিত কাঠামো। এতে শীর্ষে অফিস হেডার, বামে স্মারক ও ডানে দ্বৈত তারিখ, বামে প্রাপক ("বরাবর"), বিষয়, সূত্র, সম্বোধন ("মহোদয়,"), অনুচ্ছেদভিত্তিক মূল বক্তব্য, ডানে সমাপনী ("আপনার অনুগত,") ও স্বাক্ষর এবং নিচে সংযুক্তি ও অনুলিপি বসে।',
    structuralSteps: [
      {
        step: '১',
        title: 'শীর্ষভাগ (Office Header Block)',
        detail:
          'পৃষ্ঠার শীর্ষে মাঝখানে "গণপ্রজাতন্ত্রী বাংলাদেশ সরকার", মন্ত্রণালয়/বিভাগ, অধিদপ্তর এবং পত্র প্রেরণকারী কার্যালয়ের নাম ও ঠিকানা কেন্দ্রীভূতভাবে স্থাপিত হয়।',
      },
      {
        step: '২',
        title: 'স্মারক নম্বর ও দ্বৈত তারিখ (Memo & Dual Date Row)',
        detail:
          'হেডারের নিচে বাম প্রান্তে দাপ্তরিক স্মারক নম্বর এবং একই সারির ডান প্রান্তে উপরে বঙ্গাব্দ ও নিচে খ্রিষ্টাব্দ তারিখ বসে।',
      },
      {
        step: '৩',
        title: 'প্রাপক ব্লক (Recipient Block)',
        detail:
          'বাম মার্জিনে "বরাবর" লিখে নিচে প্রাপক কর্মকর্তার পদবি, কার্যালয়ের নাম ও ঠিকানা সুনির্দিষ্টভাবে সাজানো হয়।',
      },
      {
        step: '৪',
        title: 'বিষয় ও সূত্র (Subject & Reference)',
        detail:
          'সংক্ষিপ্ত ও স্পষ্টভাবে "বিষয়:" (বোল্ড) এবং পূর্ববর্তী পত্রের বরাত থাকলে তার নিচে "সূত্র:" (স্মারক ও তারিখসহ) যুক্ত হয়।',
      },
      {
        step: '৫',
        title: 'সম্বোধন ও মূল বক্তব্য (Salutation & Numbered Paragraphs)',
        detail:
          '"মহোদয়," সম্বোধনের পর প্রমিত দাপ্তরিক বাংলায় ("উপর্যুক্ত বিষয়ের পরিপ্রেক্ষিতে জানানো যাচ্ছে যে...") মূল বক্তব্য ও নির্দেশনা অনুচ্ছেদে সাজানো হয়।',
      },
      {
        step: '৬',
        title: 'সমাপনী ও স্বাক্ষর ব্লক (Closing & Authority Signature)',
        detail:
          'পত্রের ডান পাশে "আপনার অনুগত," লিখে নিচে স্বাক্ষরকারী কর্মকর্তার নাম (বন্ধনীর ভেতরে), পদবি, কার্যালয়, ফোন ও ইমেইল বসে।',
      },
      {
        step: '৭',
        title: 'সংযুক্তি ও অনুলিপি বিতরণ (Attachments & Distribution)',
        detail:
          'বাম পাশে সংযুক্তির তালিকা এবং নিচে "অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে:" শিরোনামে ক্রমিক নম্বরসহ অনুলিপি প্রাপকদের তালিকা তৈরি হয়।',
      },
    ],
  },
  office_order: {
    labelBn: 'অফিস আদেশ লেআউট (Office Order)',
    labelEn: 'Office Order Layout',
    secretariatRef: 'সচিবালয় নির্দেশমালা ২০১৪ — নির্দেশনা ৮৮',
    howCreatedSummary:
      'অভ্যন্তরীণ প্রশাসনিক সিদ্ধান্ত, দায়িত্ব বণ্টন, বদলি বা ছুটি মঞ্জুরের ফরম্যাট। এতে পৃথক "বরাবর" বা "মহোদয়" সম্বোধন থাকে না; মাঝখানে "অফিস আদেশ" শিরোনাম এবং পরোক্ষ ও নির্দেশনামূলক বাক্যে অনুচ্ছেদ গঠিত হয়।',
    structuralSteps: [
      {
        step: '১',
        title: 'শীর্ষভাগ ও স্মারক-তারিখ',
        detail:
          'উপরে অফিস হেডার এবং নিচে বামে স্মারক নম্বর ও ডানে বঙ্গাব্দ/খ্রিষ্টাব্দ তারিখ বসে।',
      },
      {
        step: '২',
        title: 'কেন্দ্রীভূত শিরোনাম ("অফিস আদেশ") ও বিষয়',
        detail:
          'পৃষ্ঠার মাঝখানে বোল্ড ও আন্ডারলাইনসহ "অফিস আদেশ" লেখা হয় (অথবা প্রযোজ্য ক্ষেত্রে বিষয় উল্লেখ থাকে)। এতে প্রাপক বা সম্বোধন ব্লক থাকে না।',
      },
      {
        step: '৩',
        title: 'নির্দেশনামূলক মূল অনুচ্ছেদসমূহ',
        detail:
          'প্রথম অনুচ্ছেদে আদেশের প্রেক্ষাপট ও সিদ্ধান্ত এবং পরবর্তী অনুচ্ছেদে শর্তাবলি ও কার্যকর হওয়ার সময় ("যথাযথ কর্তৃপক্ষের অনুমোদনক্রমে এ আদেশ অবিলম্বে কার্যকর হবে") উল্লেখ থাকে।',
      },
      {
        step: '৪',
        title: 'স্বাক্ষর ও বিতরণ তালিকা',
        detail:
          '"আপনার অনুগত" ছাড়াই ডান পাশে সরাসরি স্বাক্ষরকারীর নাম-পদবি এবং নিচে সংশ্লিষ্ট কর্মকর্তা ও দপ্তরে বিতরণের ক্রমিক তালিকা বসে।',
      },
    ],
  },
  notification: {
    labelBn: 'প্রজ্ঞাপন লেআউট (Notification)',
    labelEn: 'Government Notification Layout',
    secretariatRef: 'সচিবালয় নির্দেশমালা ২০১৪ — নির্দেশনা ৮৯',
    howCreatedSummary:
      'গেজেটে প্রকাশযোগ্য বা বিধিগত সরকারি সিদ্ধান্ত ঘোষণার ফরম্যাট। এতে উপরে তারিখ ও স্মারকের পর মাঝখানে "প্রজ্ঞাপন" শিরোনাম এবং শেষে "রাষ্ট্রপতির আদেশক্রমে" বা কর্তৃপক্ষের আদেশক্রমে স্বাক্ষর বসে।',
    structuralSteps: [
      {
        step: '১',
        title: 'মন্ত্রণালয়/বিভাগীয় হেডার, তারিখ ও প্রজ্ঞাপন নম্বর',
        detail:
          'শীর্ষে মন্ত্রণালয়/বিভাগের নাম, ডানে দ্বৈত তারিখ এবং বামে প্রজ্ঞাপন/স্মারক নম্বর স্থাপিত হয়।',
      },
      {
        step: '২',
        title: 'কেন্দ্রীভূত শিরোনাম ("প্রজ্ঞাপন")',
        detail:
          'মাঝখানে বোল্ড অক্ষরে "প্রজ্ঞাপন" শিরোনাম বসে; কোনো প্রাপক বা সম্বোধন থাকে না।',
      },
      {
        step: '৩',
        title: 'বিধিগত মূল ঘোষণা ও আদেশক্রমে স্বাক্ষর',
        detail:
          'আইন/বিধির ক্ষমতা উল্লেখপূর্বক মূল ঘোষণা এবং ডানে "রাষ্ট্রপতির আদেশক্রমে" / "যথাযথ কর্তৃপক্ষের আদেশক্রমে" স্বাক্ষর ও নিচে গেজেট/অনুলিপি বিতরণ তালিকা বসে।',
      },
    ],
  },
  circular: {
    labelBn: 'পরিপত্র লেআউট (Circular)',
    labelEn: 'Circular Layout',
    secretariatRef: 'সচিবালয় নির্দেশমালা ২০১৪ — নির্দেশনা ৯০',
    howCreatedSummary:
      'অধীনস্থ সকল দপ্তর বা সংশ্লিষ্ট সকলের অবগতি ও অনুসরণের জন্য জারি করা সাধারণ নির্দেশনা। মাঝখানে "পরিপত্র" শিরোনাম ও তার নিচে "বিষয়:" থাকে।',
    structuralSteps: [
      {
        step: '১',
        title: 'অফিস হেডার, স্মারক ও দ্বৈত তারিখ',
        detail: 'শীর্ষে হেডার এবং নিচে বামে পরিপত্র/স্মারক নম্বর ও ডানে তারিখ বসে।',
      },
      {
        step: '২',
        title: 'কেন্দ্রীভূত "পরিপত্র" শিরোনাম ও বিষয়',
        detail: 'মাঝখানে "পরিপত্র" শিরোনাম এবং নিচে সুনির্দিষ্ট "বিষয়:" উল্লেখ থাকে।',
      },
      {
        step: '৩',
        title: 'ক্রমবিন্যস্ত নির্দেশনা ও ব্যাপক বিতরণ তালিকা',
        detail:
          'অনুচ্ছেদ বা ক্রমিক নম্বর দিয়ে পালনীয় নির্দেশনা এবং শেষে সকল সংশ্লিষ্ট দপ্তরের জন্য বিতরণ তালিকা যুক্ত হয়।',
      },
    ],
  },
  do_letter: {
    labelBn: 'আধা-সরকারি পত্র লেআউট (D.O. Letter)',
    labelEn: 'Demi-Official (D.O.) Letter Layout',
    secretariatRef: 'সচিবালয় নির্দেশমালা ২০১৪ — নির্দেশনা ৮৬',
    howCreatedSummary:
      'কর্মকর্তাদের মধ্যে ব্যক্তিগত মনোযোগ আকর্ষণের জন্য উত্তম পুরুষে ("আমি...") লিখিত পত্র। উপরে বামে প্রেরকের নাম-পদবি, সম্বোধনে "প্রিয়...", সমাপনীতে "আপনার বিশ্বস্ত," এবং পত্রের নিচে বাম পাশে প্রাপকের নাম ও পূর্ণ ঠিকানা বসে।',
    structuralSteps: [
      {
        step: '১',
        title: 'শীর্ষভাগ ও প্রেরক পরিচিতি',
        detail:
          'শীর্ষে দপ্তরের নাম, বামে প্রেরক কর্মকর্তার নাম ও পদবি এবং ডানে ডি.ও. নম্বর ও তারিখ বসে।',
      },
      {
        step: '২',
        title: 'আন্তরিক সম্বোধন ও উত্তম পুরুষে মূল বক্তব্য',
        detail:
          '"প্রিয় মহোদয়," বা নাম উল্লেখপূর্বক সম্বোধন এবং ব্যক্তিগত ও সৌজন্যমূলক ভঙ্গিতে মূল বিষয়ের গুরুত্ব তুলে ধরা হয়।',
      },
      {
        step: '৩',
        title: 'ডানে সমাপনী ("আপনার বিশ্বস্ত,") ও বামে নিচে প্রাপকের বক্স',
        detail:
          'ডানে স্বাক্ষর এবং স্বাক্ষরের নিচে বাম প্রান্তে প্রাপক কর্মকর্তার নাম, পদবি ও কার্যালয়ের ঠিকানা স্থাপিত হয়।',
      },
    ],
  },
  meeting_notice: {
    labelBn: 'সভার নোটিশ লেআউট (Meeting Notice)',
    labelEn: 'Meeting Notice Layout',
    secretariatRef: 'সচিবালয় নির্দেশমালা ২০১৪ — অধ্যায় ৭ (সভা ও কার্যবিবরণী)',
    howCreatedSummary:
      'সভার তারিখ, সময়, স্থান, সভাপতি ও আলোচ্যসূচি (Agenda) উল্লেখপূর্বক সংশ্লিষ্ট সদস্যদের উপস্থিত থাকার আমন্ত্রণপত্র বা নোটিশ।',
    structuralSteps: [
      {
        step: '১',
        title: 'হেডার, স্মারক, তারিখ ও "সভার নোটিশ" শিরোনাম',
        detail: 'শীর্ষে কার্যালয়ের হেডার, বামে স্মারক ও ডানে তারিখ এবং মাঝখানে "সভার নোটিশ" ও বিষয় বসে।',
      },
      {
        step: '২',
        title: 'সভার তারিখ, সময়, স্থান ও আলোচ্যসূচি',
        detail:
          'মূল অনুচ্ছেদে সভার তারিখ, সময়, স্থান ও সভাপতির পদবি এবং নিচে ক্রমিক নম্বরসহ আলোচ্যসূচি (Agenda) সাজানো হয়।',
      },
      {
        step: '৩',
        title: 'স্বাক্ষর ও সদস্যদের বিতরণ তালিকা',
        detail:
          'ডানে আহ্বায়ক/সদস্য-সচিবের স্বাক্ষর এবং নিচে সভার সকল সদস্যকে উপস্থিত থাকার অনুরোধসহ বিতরণ তালিকা বসে।',
      },
    ],
  },
  meeting_minutes: {
    labelBn: 'সভার কার্যবিবরণী লেআউট (Meeting Minutes)',
    labelEn: 'Meeting Minutes Layout',
    secretariatRef: 'সচিবালয় নির্দেশমালা ২০১৪ — অধ্যায় ৭',
    howCreatedSummary:
      'অনুষ্ঠিত সভার সভাপতি, তারিখ, সময়, স্থান, উপস্থিতি এবং প্রতিটি আলোচ্যসূচির বিপরীতে আলোচনা, গৃহীত সিদ্ধান্ত ও বাস্তবায়নকারী কর্তৃপক্ষের কাঠামোগত বিবরণী।',
    structuralSteps: [
      {
        step: '১',
        title: 'সভার শিরোনাম ও মেটাডাটা ব্লক',
        detail:
          'সভার নাম, সভাপতি, তারিখ, সময় ও স্থানের সুনির্দিষ্ট বিবরণী শীর্ষে সাজানো হয়।',
      },
      {
        step: '২',
        title: 'আলোচনা, গৃহীত সিদ্ধান্ত ও দায়িত্বপ্রাপ্ত কর্মকর্তা/দপ্তর',
        detail:
          'সভাপতির স্বাগত বক্তব্যের পর প্রতিটি আলোচ্যসূচির আলোচনা, সুস্পষ্ট সিদ্ধান্ত এবং বাস্তবায়নের দায়িত্ব অনুচ্ছেদ বা ছক আকারে তৈরি হয়।',
      },
      {
        step: '৩',
        title: 'সভাপতির স্বাক্ষর ও কার্যবিবরণী বিতরণ',
        detail:
          'শেষে সভাপতির স্বাক্ষর এবং সভার সদস্য ও বাস্তবায়নকারী দপ্তরসমূহে কার্যবিবরণী প্রেরণের স্মারক ও অনুলিপি তালিকা যুক্ত হয়।',
      },
    ],
  },
  certificate: {
    labelBn: 'প্রত্যয়নপত্র / সনদ / NOC লেআউট (Certificate / NOC)',
    labelEn: 'Certificate / NOC Layout',
    secretariatRef: 'প্রমিত দাপ্তরিক প্রত্যয়ন ও অনাপত্তিপত্র কাঠামো',
    howCreatedSummary:
      'সংশ্লিষ্ট কর্মকর্তা, কর্মচারী বা নাগরিকের অনুকূলে দাপ্তরিক প্রত্যয়ন, অভিজ্ঞতা সনদ বা অনাপত্তিপত্র (NOC) প্রদানের আনুষ্ঠানিক ফরম্যাট।',
    structuralSteps: [
      {
        step: '১',
        title: 'অফিস হেডার, স্মারক ও তারিখ',
        detail: 'শীর্ষে কার্যালয়ের পূর্ণ হেডার এবং বামে স্মারক নম্বর ও ডানে তারিখ বসে।',
      },
      {
        step: '২',
        title: 'কেন্দ্রীভূত শিরোনাম ("প্রত্যয়নপত্র" / "অনাপত্তিপত্র (NOC)")',
        detail: 'পৃষ্ঠার মাঝখানে বড় ও বোল্ড অক্ষরে সনদ বা প্রত্যয়নপত্রের শিরোনাম স্থাপিত হয়।',
      },
      {
        step: '৩',
        title: 'প্রত্যয়নকৃত বিবরণ ও কর্তৃপক্ষের সিল-স্বাক্ষর',
        detail:
          '"এই মর্মে প্রত্যয়ন করা যাচ্ছে যে..." দিয়ে শুরু হয়ে ব্যক্তির নাম, পদবি/পরিচয় ও শর্তাবলি এবং ডানে কর্তৃপক্ষের স্বাক্ষর বসে।',
      },
    ],
  },
};

/* 2. SECRETARIAT INSTRUCTIONS KNOWLEDGE BASE & ADMIN TEMPLATE MANAGER */
export const KnowledgeAndTemplatesManager: React.FC<{
  mode: 'templates' | 'knowledge';
  documentTypes: DocumentTypeConfig[];
  knowledgeRules: SecretariatKnowledgeRule[];
  isAdmin: boolean;
  onSaveCustomTemplate: (t: DocumentTypeConfig) => Promise<void>;
  onResetTemplateToDefault?: (id: string) => Promise<void>;
  onToggleTemplateActive: (id: string) => Promise<void>;
  onUseTemplate: (t: DocumentTypeConfig) => void;
  onSaveKnowledgeRule: (r: SecretariatKnowledgeRule) => Promise<void>;
  onToggleRuleActive: (id: string) => Promise<void>;
}> = ({
  mode,
  documentTypes,
  knowledgeRules,
  isAdmin,
  onSaveCustomTemplate,
  onResetTemplateToDefault,
  onToggleTemplateActive,
  onUseTemplate,
  onSaveKnowledgeRule,
  onToggleRuleActive,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewTemplateModal, setShowNewTemplateModal] = useState(false);
  const [showNewRuleModal, setShowNewRuleModal] = useState(false);

  // Format Creation Inspector ("ফরম্যাট গঠন দেখুন") & Template Editor ("সম্পাদনা ও সংরক্ষণ") state
  const [inspectingTemplate, setInspectingTemplate] = useState<DocumentTypeConfig | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<DocumentTypeConfig | null>(null);
  const [editMandatoryFieldsText, setEditMandatoryFieldsText] = useState('');
  const [editOptionalFieldsText, setEditOptionalFieldsText] = useState('');
  const [templateSaveBanner, setTemplateSaveBanner] = useState<string | null>(null);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  // Step-by-Step Format Blueprint inline edit state
  const [isEditingBlueprint, setIsEditingBlueprint] = useState(false);
  const [draftBlueprintSteps, setDraftBlueprintSteps] = useState<FormatBlueprintStep[]>([]);
  const [isSavingBlueprint, setIsSavingBlueprint] = useState(false);
  const [showInspectorBlockLabels, setShowInspectorBlockLabels] = useState(false);

  const getEffectiveBlueprintSteps = (tpl: DocumentTypeConfig): FormatBlueprintStep[] => {
    if (tpl.formatBlueprintSteps && tpl.formatBlueprintSteps.length > 0) {
      return tpl.formatBlueprintSteps;
    }
    return LAYOUT_STYLE_METADATA[tpl.layoutStyle]?.structuralSteps || [];
  };

  const startEditingBlueprint = (tpl: DocumentTypeConfig) => {
    const steps = getEffectiveBlueprintSteps(tpl).map((s, idx) => ({
      step: toBengaliDigits(idx + 1),
      title: s.title,
      detail: s.detail,
    }));
    setDraftBlueprintSteps(steps);
    setIsEditingBlueprint(true);
  };

  const cancelEditingBlueprint = () => {
    setIsEditingBlueprint(false);
    setDraftBlueprintSteps([]);
  };

  const handleUpdateBlueprintStep = (
    index: number,
    field: 'title' | 'detail',
    value: string
  ) => {
    setDraftBlueprintSteps((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleMoveBlueprintStep = (index: number, direction: -1 | 1) => {
    setDraftBlueprintSteps((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next.map((s, idx) => ({ ...s, step: toBengaliDigits(idx + 1) }));
    });
  };

  const handleDeleteBlueprintStep = (index: number) => {
    setDraftBlueprintSteps((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((s, idx) => ({ ...s, step: toBengaliDigits(idx + 1) }))
    );
  };

  const handleAddBlueprintStep = () => {
    setDraftBlueprintSteps((prev) => [
      ...prev,
      {
        step: toBengaliDigits(prev.length + 1),
        title: '',
        detail: '',
      },
    ]);
  };

  const handleResetBlueprintDraft = (tpl: DocumentTypeConfig) => {
    const defaults = (LAYOUT_STYLE_METADATA[tpl.layoutStyle]?.structuralSteps || []).map(
      (s, idx) => ({
        step: toBengaliDigits(idx + 1),
        title: s.title,
        detail: s.detail,
      })
    );
    setDraftBlueprintSteps(defaults);
  };

  const handleSaveBlueprint = async (tpl: DocumentTypeConfig) => {
    const cleanedSteps = draftBlueprintSteps
      .map((s) => ({
        step: s.step,
        title: s.title.trim(),
        detail: s.detail.trim(),
      }))
      .filter((s) => s.title || s.detail)
      .map((s, idx) => ({
        step: toBengaliDigits(idx + 1),
        title: s.title || `ধাপ ${toBengaliDigits(idx + 1)}`,
        detail: s.detail,
      }));

    if (cleanedSteps.length === 0) {
      setTemplateSaveBanner('কমপক্ষে একটি ধাপ থাকতে হবে। ধাপ যোগ করে সংরক্ষণ করুন।');
      return;
    }

    setIsSavingBlueprint(true);
    try {
      const updatedTpl: DocumentTypeConfig = {
        ...tpl,
        formatBlueprintSteps: cleanedSteps,
      };
      await onSaveCustomTemplate(updatedTpl);
      setInspectingTemplate(updatedTpl);
      if (editingTemplate?.id === updatedTpl.id) {
        setEditingTemplate(updatedTpl);
      }
      setIsEditingBlueprint(false);
      setDraftBlueprintSteps([]);
      setTemplateSaveBanner(
        `"${updatedTpl.nameBn}"-এর ধাপে ধাপে ফরম্যাট ব্লুপ্রিন্ট (${toBengaliDigits(
          cleanedSteps.length
        )}টি ধাপ) সফলভাবে সংরক্ষিত হয়েছে।`
      );
    } finally {
      setIsSavingBlueprint(false);
    }
  };

  const [newTplNameBn, setNewTplNameBn] = useState('');
  const [newTplNameEn, setNewTplNameEn] = useState('');
  const [newTplCategory, setNewTplCategory] = useState<DocumentCategoryCode>(
    'A_GENERAL_CORRESPONDENCE'
  );
  const [newTplLayout, setNewTplLayout] =
    useState<DocumentLayoutStyle>('official_letter');
  const [newTplDescription, setNewTplDescription] = useState('');
  const [newTplRules, setNewTplRules] = useState('');
  const [newTplSampleSub, setNewTplSampleSub] = useState('');
  const [newTplSampleBody, setNewTplSampleBody] = useState('');

  const [newRuleNum, setNewRuleNum] = useState('');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleCategory] = useState('সাধারণ পত্রযোগাযোগ');
  const [newRuleSource, setNewRuleSource] = useState(
    'বাংলাদেশ সচিবালয় নির্দেশমালা, ২০১৪'
  );
  const [newRuleVersion, setNewRuleVersion] = useState('২০১৪ (সংশোধিত)');
  const [newRuleDate, setNewRuleDate] = useState('২০১৪-১২-০১');
  const [newRuleContent, setNewRuleContent] = useState('');

  const [editingTemplateMethod, setEditingTemplateMethod] =
    useState<TemplateCreationMethod>('blueprint');

  const openTemplateEditor = (
    tpl: DocumentTypeConfig,
    method: TemplateCreationMethod = 'blueprint'
  ) => {
    setEditingTemplateMethod(method);
    setEditingTemplate({ ...tpl });
    setEditMandatoryFieldsText((tpl.mandatoryFields || []).join(', '));
    setEditOptionalFieldsText((tpl.optionalFields || []).join(', '));
  };

  const handleGeneratePreviewFromInspectorBlueprint = async (
    tpl: DocumentTypeConfig
  ) => {
    const stepsToUse = isEditingBlueprint
      ? draftBlueprintSteps
          .map((s) => ({
            step: s.step,
            title: s.title.trim(),
            detail: s.detail.trim(),
          }))
          .filter((s) => s.title || s.detail)
          .map((s, idx) => ({
            step: toBengaliDigits(idx + 1),
            title: s.title || `ধাপ ${toBengaliDigits(idx + 1)}`,
            detail: s.detail,
          }))
      : getEffectiveBlueprintSteps(tpl);

    const compiledBlocks = compileBlueprintStepsToBlocks(tpl, stepsToUse);
    const updatedTpl: DocumentTypeConfig = {
      ...tpl,
      formatBlueprintSteps: stepsToUse,
      blockLayout: compiledBlocks,
    };
    await onSaveCustomTemplate(updatedTpl);
    setInspectingTemplate(updatedTpl);
    setIsEditingBlueprint(false);
    openTemplateEditor(updatedTpl, 'blueprint');
    setTemplateSaveBanner(
      `"${updatedTpl.nameBn}"-এর ব্লুপ্রিন্ট নিয়ম অনুযায়ী A4 প্রিভিউ পত্র তৈরি হয়েছে। এখন অংশগুলো সরাতে (Move) ও আকার পরিবর্তন (Resize) করে চূড়ান্ত ফরম্যাট সংরক্ষণ করুন।`
    );
  };

  const isBuiltInModified = (tpl: DocumentTypeConfig): boolean => {
    const original = INITIAL_DOCUMENT_TYPES.find((it) => it.id === tpl.id);
    if (!original) return false;
    return (
      Boolean(tpl.isFormatLocked) ||
      Boolean(tpl.blockLayout && tpl.blockLayout.length > 0) ||
      Boolean(tpl.formatBlueprintSteps && tpl.formatBlueprintSteps.length > 0) ||
      original.nameBn !== tpl.nameBn ||
      original.nameEn !== tpl.nameEn ||
      original.category !== tpl.category ||
      original.layoutStyle !== tpl.layoutStyle ||
      original.description !== tpl.description ||
      original.draftingRules !== tpl.draftingRules ||
      original.sampleSubject !== tpl.sampleSubject ||
      original.sampleBodyPrompt !== tpl.sampleBodyPrompt ||
      original.defaultSalutation !== tpl.defaultSalutation ||
      original.defaultClosing !== tpl.defaultClosing ||
      original.defaultDistributionHeading !== tpl.defaultDistributionHeading ||
      original.requiresRecipient !== tpl.requiresRecipient ||
      original.requiresSubject !== tpl.requiresSubject ||
      original.requiresReference !== tpl.requiresReference ||
      original.requiresSalutation !== tpl.requiresSalutation
    );
  };

  const handleFileUploadToRule = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setNewRuleContent((prev) => (prev ? `${prev}\n\n${text}` : text));
      if (!newRuleTitle) setNewRuleTitle(file.name);
    };
    reader.readAsText(file);
  };

  if (mode === 'templates') {
    const activeInspectingTemplate = inspectingTemplate
      ? documentTypes.find((t) => t.id === inspectingTemplate.id) ||
        inspectingTemplate
      : null;

    const filteredTemplates = documentTypes.filter((t) => {
      const matchesCat =
        selectedCategory === 'ALL' || t.category === selectedCategory;
      const matchesSearch =
        !searchQuery.trim() ||
        t.nameBn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.nameEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });

    return (
      <div className="space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                সরকারি পত্রের টেমপ্লেট ভাণ্ডার ({toBengaliDigits(documentTypes.length)}টি)
              </h2>
              <p className="text-xs text-slate-500">
                সচিবালয় নির্দেশমালা অনুযায়ী সকল ক্যাটাগরির প্রমিত পত্রের ফরম্যাট কীভাবে তৈরি হয় তা দেখুন, যেকোনো টেমপ্লেট সম্পাদনা (Edit) ও সংরক্ষণ (Save) করুন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewTemplateModal(!showNewTemplateModal)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন টেমপ্লেট যোগ করুন</span>
            </button>
          </div>

          {templateSaveBanner && (
            <div className="px-4 py-2.5 text-xs font-medium text-emerald-950 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>{templateSaveBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setTemplateSaveBanner(null)}
                className="text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          )}

          {/* MODAL / PANEL 1: HOW THE FORMAT IS CREATED INSPECTOR ("ফরম্যাট কীভাবে তৈরি হয় ও কাঠামোগত বিশ্লেষণ") */}
          {activeInspectingTemplate && (
            <div className="p-5 bg-slate-50 dark:bg-slate-800/70 border-2 border-emerald-700/60 dark:border-emerald-600/60 rounded-lg space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                    <Layers className="w-4 h-4" />
                    <span>ফরম্যাট গঠন ও তৈরির প্রক্রিয়া (How This Format Is Created)</span>
                    <span>·</span>
                    <span>
                      {LAYOUT_STYLE_METADATA[activeInspectingTemplate.layoutStyle]?.secretariatRef}
                    </span>
                    {activeInspectingTemplate.isFormatLocked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-700 text-white rounded">
                        {activeInspectingTemplate.finalizedMethod === 'image' ? (
                          <ImageIcon className="w-3 h-3" />
                        ) : (
                          <Lock className="w-3 h-3" />
                        )}
                        <span>
                          {activeInspectingTemplate.finalizedMethod === 'image'
                            ? 'ছবি আপলোড + এআই থেকে চূড়ান্তকৃত'
                            : activeInspectingTemplate.finalizedMethod === 'alt_upload'
                            ? 'ফাইল আপলোড থেকে চূড়ান্তকৃত'
                            : activeInspectingTemplate.finalizedMethod === 'blueprint'
                            ? 'ব্লুপ্রিন্ট নিয়ম থেকে চূড়ান্তকৃত'
                            : 'চূড়ান্ত A4 ফরম্যাট লককৃত'}
                        </span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {activeInspectingTemplate.nameBn} ({activeInspectingTemplate.nameEn})
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {activeInspectingTemplate.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openTemplateEditor(
                        activeInspectingTemplate,
                        activeInspectingTemplate.finalizedMethod || 'blueprint'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-emerald-600 rounded cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-emerald-700" />
                    <span>ফরম্যাট সম্পাদনা করুন (Edit)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseTemplate(activeInspectingTemplate)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>এই ফরম্যাটে পত্র তৈরি করুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingBlueprint(false);
                      setInspectingTemplate(null);
                    }}
                    className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                    title="বন্ধ করুন"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Column (7 cols): Step-by-Step Format Architecture & AI Rules */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      ১. লেআউট ইঞ্জিন ও কাঠামোগত সারসংক্ষেপ ({LAYOUT_STYLE_METADATA[activeInspectingTemplate.layoutStyle]?.labelBn})
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {LAYOUT_STYLE_METADATA[activeInspectingTemplate.layoutStyle]?.howCreatedSummary}
                    </p>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          ২. ফরম্যাটটি যেভাবে ধাপে ধাপে গঠিত হয় (Step-by-Step Format Blueprint)
                        </h4>
                        {activeInspectingTemplate.formatBlueprintSteps &&
                          activeInspectingTemplate.formatBlueprintSteps.length > 0 &&
                          !isEditingBlueprint && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded">
                              সম্পাদিত
                            </span>
                          )}
                      </div>

                      {!isEditingBlueprint ? (
                        <button
                          type="button"
                          onClick={() => startEditingBlueprint(activeInspectingTemplate)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>সম্পাদনা করুন (Edit)</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleResetBlueprintDraft(activeInspectingTemplate)}
                            disabled={isSavingBlueprint}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer disabled:opacity-50"
                            title="মূল ডিফল্ট ধাপে ফিরিয়ে আনুন"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>ডিফল্ট ধাপ</span>
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditingBlueprint}
                            disabled={isSavingBlueprint}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3 h-3" />
                            <span>বাতিল</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveBlueprint(activeInspectingTemplate)}
                            disabled={isSavingBlueprint}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3 h-3" />
                            <span>{isSavingBlueprint ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন (Save)'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {!isEditingBlueprint ? (
                      <div className="space-y-2.5">
                        {getEffectiveBlueprintSteps(activeInspectingTemplate).map((st, idx) => (
                          <div
                            key={`${st.step}_${idx}`}
                            className="flex items-start gap-2.5 p-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 rounded"
                          >
                            <span className="w-5 h-5 rounded bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {st.step || toBengaliDigits(idx + 1)}
                            </span>
                            <div className="space-y-0.5 text-xs">
                              <p className="font-bold text-slate-900 dark:text-white">
                                {st.title}
                              </p>
                              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                                {st.detail}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {draftBlueprintSteps.map((st, idx) => (
                          <div
                            key={`edit_step_${idx}`}
                            className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-emerald-200 dark:border-emerald-800/70 rounded space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 rounded bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                  {toBengaliDigits(idx + 1)}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  ধাপ {toBengaliDigits(idx + 1)}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleMoveBlueprintStep(idx, -1)}
                                  disabled={idx === 0}
                                  className="p-1 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded hover:border-emerald-600 disabled:opacity-35 cursor-pointer"
                                  title="উপরে তুলুন"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveBlueprintStep(idx, 1)}
                                  disabled={idx === draftBlueprintSteps.length - 1}
                                  className="p-1 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded hover:border-emerald-600 disabled:opacity-35 cursor-pointer"
                                  title="নিচে নামান"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBlueprintStep(idx)}
                                  disabled={draftBlueprintSteps.length <= 1}
                                  className="p-1 text-red-600 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded hover:border-red-500 disabled:opacity-35 cursor-pointer"
                                  title="ধাপ মুছুন"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <input
                              type="text"
                              value={st.title}
                              onChange={(e) =>
                                handleUpdateBlueprintStep(idx, 'title', e.target.value)
                              }
                              placeholder="ধাপের শিরোনাম লিখুন (যেমন: অফিস হেডার, স্মারক ও তারিখ)"
                              className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-emerald-600"
                            />
                            <textarea
                              rows={2}
                              value={st.detail}
                              onChange={(e) =>
                                handleUpdateBlueprintStep(idx, 'detail', e.target.value)
                              }
                              placeholder="এই ধাপটি কীভাবে গঠিত হয় তার বিস্তারিত বিবরণ লিখুন..."
                              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-emerald-600 leading-relaxed"
                            />
                          </div>
                        ))}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleAddBlueprintStep}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>নতুন ধাপ যোগ করুন</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSaveBlueprint(activeInspectingTemplate)}
                            disabled={isSavingBlueprint}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {isSavingBlueprint
                                ? 'সংরক্ষণ হচ্ছে...'
                                : 'পরিবর্তন সংরক্ষণ করুন (Save)'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Direct Actions: (a) Generate Preview from Blueprint, (b) Upload Picture + AI Preview, or Alternative Upload */}
                    <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleGeneratePreviewFromInspectorBlueprint(
                            activeInspectingTemplate
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          (ক) এই ব্লুপ্রিন্ট নিয়ম অনুযায়ী প্রিভিউ পত্র তৈরি করুন
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openTemplateEditor(activeInspectingTemplate, 'image')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-emerald-600 rounded cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                        <span>(খ) ছবি আপলোড ও এআই প্রিভিউ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openTemplateEditor(activeInspectingTemplate, 'alt_upload')
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-emerald-600 rounded cursor-pointer"
                      >
                        <FileUp className="w-3.5 h-3.5 text-emerald-700" />
                        <span>বিকল্প আপলোড অপশন</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5 text-xs">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      ৩. এই টেমপ্লেটের খসড়া প্রণয়ন বিধি (AI & Secretariat Drafting Rules)
                    </h4>
                    <p className="p-2.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded text-slate-800 dark:text-slate-200 leading-relaxed">
                      {activeInspectingTemplate.draftingRules}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded border border-slate-200 dark:border-slate-700">
                        <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          কাঠামোগত বৈশিষ্ট্যসমূহ:
                        </p>
                        <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                          <li>
                            • প্রাপক ব্লক: {activeInspectingTemplate.requiresRecipient ? 'প্রয়োজন (বরাবর)' : 'প্রযোজ্য নয়'}
                          </li>
                          <li>
                            • বিষয় লাইন: {activeInspectingTemplate.requiresSubject ? 'প্রয়োজন' : 'প্রযোজ্য নয়'}
                          </li>
                          <li>
                            • সূত্র লাইন: {activeInspectingTemplate.requiresReference ? 'বাধ্যতামূলক' : 'ঐচ্ছিক'}
                          </li>
                          <li>
                            • ডিফল্ট সম্বোধন: {activeInspectingTemplate.defaultSalutation || 'প্রযোজ্য নয়'}
                          </li>
                          <li>
                            • ডিফল্ট সমাপনী: {activeInspectingTemplate.defaultClosing || 'সরাসরি স্বাক্ষর'}
                          </li>
                        </ul>
                      </div>
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded border border-slate-200 dark:border-slate-700">
                        <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          বাধ্যতামূলক ও ঐচ্ছিক ক্ষেত্রসমূহ:
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          <span className="font-semibold">বাধ্যতামূলক:</span>{' '}
                          {(activeInspectingTemplate.mandatoryFields || []).join(', ') || 'header, subject, mainBody, signature'}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                          <span className="font-semibold">ঐচ্ছিক:</span>{' '}
                          {(activeInspectingTemplate.optionalFields || []).join(', ') || 'memoNumber, date, distribution'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column (5 cols): Visual A4 Format Blueprint showing the Exact Finalized Preview Letter */}
                <div className="lg:col-span-5">
                  <div className="bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg p-4 space-y-3 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                      <div>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                          ভিজ্যুয়াল A4 ফরম্যাট ব্লুপ্রিন্ট (নমুনা কাঠামো)
                        </span>
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                          {activeInspectingTemplate.isFormatLocked
                            ? 'চূড়ান্তকৃত প্রিভিউ পত্র (Finalized Preview Letter)'
                            : LAYOUT_STYLE_METADATA[activeInspectingTemplate.layoutStyle]?.labelBn}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setShowInspectorBlockLabels((prev) => !prev)
                        }
                        className={`px-2 py-1 text-[10.5px] font-semibold border rounded cursor-pointer transition-colors ${
                          showInspectorBlockLabels
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-600'
                        }`}
                      >
                        {showInspectorBlockLabels
                          ? 'লেবেল লুকান'
                          : 'অংশের লেবেল দেখুন'}
                      </button>
                    </div>

                    {/* Finalized Source Banner (Clearly shows Picture Upload + AI / Blueprint / File Upload) */}
                    {activeInspectingTemplate.isFormatLocked && (
                      <div className="p-2.5 bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                            {activeInspectingTemplate.finalizedMethod === 'image' ? (
                              <ImageIcon className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            ) : activeInspectingTemplate.finalizedMethod === 'alt_upload' ? (
                              <FileUp className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            )}
                            <span>
                              {activeInspectingTemplate.finalizedMethod === 'image'
                                ? 'ছবি আপলোড + এআই থেকে চূড়ান্তকৃত ফরম্যাট'
                                : activeInspectingTemplate.finalizedMethod === 'alt_upload'
                                ? 'ফরম্যাট ফাইল আপলোড থেকে চূড়ান্তকৃত'
                                : activeInspectingTemplate.finalizedMethod === 'blueprint'
                                ? 'ধাপে ধাপে ব্লুপ্রিন্ট নিয়ম থেকে চূড়ান্তকৃত'
                                : 'চূড়ান্ত A4 ফরম্যাট লক ও সংরক্ষিত'}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <Lock className="w-2.5 h-2.5" />
                            <span>লককৃত</span>
                          </span>
                        </div>

                        {activeInspectingTemplate.finalizedMethod === 'image' &&
                          activeInspectingTemplate.finalizedReferenceImageName && (
                            <p className="text-[10.5px] font-medium text-emerald-800 dark:text-emerald-300">
                              রেফারেন্স ছবি: {activeInspectingTemplate.finalizedReferenceImageName}
                            </p>
                          )}

                        {activeInspectingTemplate.finalizedSummaryBn && (
                          <p className="text-[10.5px] text-slate-700 dark:text-slate-300 leading-relaxed">
                            {activeInspectingTemplate.finalizedSummaryBn}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Exact Finalized A4 Preview Letter */}
                    <FinalizedTemplateA4Preview
                      template={activeInspectingTemplate}
                      showBlockLabels={showInspectorBlockLabels}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MODAL / PANEL 2: INTERACTIVE A4 PAGE SIZE DRAFT LETTER TEMPLATE EDITOR & FORMAT LOCK */}
          {editingTemplate && (
            <A4TemplateLayoutEditor
              key={`${editingTemplate.id}_${editingTemplateMethod}`}
              template={editingTemplate}
              initialMode="edit"
              initialMethod={editingTemplateMethod}
              isBuiltInTemplate={INITIAL_DOCUMENT_TYPES.some(
                (it) => it.id === editingTemplate.id
              )}
              onSaveBlueprintOnly={async (updatedTpl) => {
                await onSaveCustomTemplate(updatedTpl);
                setEditingTemplate(updatedTpl);
                if (inspectingTemplate && inspectingTemplate.id === updatedTpl.id) {
                  setInspectingTemplate(updatedTpl);
                }
              }}
              onSaveAndLockTemplate={async (lockedTpl) => {
                await onSaveCustomTemplate(lockedTpl);
                setEditingTemplate(lockedTpl);
                if (inspectingTemplate && inspectingTemplate.id === lockedTpl.id) {
                  setInspectingTemplate(lockedTpl);
                }
                setTemplateSaveBanner(
                  `"${lockedTpl.nameBn}" টেমপ্লেটের চূড়ান্ত ফরম্যাট লক ও সংরক্ষণ করা হয়েছে। এখন থেকে এই ফরম্যাটে যত পত্র তৈরি ও প্রকাশ করবেন তা কঠোরভাবে এই কাঠামো অনুসরণ করবে।`
                );
              }}
              onResetToDefault={
                onResetTemplateToDefault
                  ? async (id) => {
                      await onResetTemplateToDefault(id);
                      const orig = INITIAL_DOCUMENT_TYPES.find((it) => it.id === id);
                      if (orig) {
                        setEditingTemplate(orig);
                        if (inspectingTemplate?.id === orig.id) {
                          setInspectingTemplate(orig);
                        }
                        setTemplateSaveBanner(
                          `"${orig.nameBn}" টেমপ্লেটটি মূল সচিবালয় নির্দেশমালা ডিফল্টে রিসেট করা হয়েছে।`
                        );
                      }
                    }
                  : undefined
              }
              onUseTemplate={(tpl) => onUseTemplate(tpl)}
              onClose={() => setEditingTemplate(null)}
            />
          )}

          {showNewTemplateModal && (
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
              <h3 className="text-sm font-bold">নতুন দাপ্তরিক পত্রের ধরন / টেমপ্লেট সংযোজন</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={newTplNameBn}
                  onChange={(e) => setNewTplNameBn(e.target.value)}
                  placeholder="টেমপ্লেটের বাংলা নাম *"
                  className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  type="text"
                  value={newTplNameEn}
                  onChange={(e) => setNewTplNameEn(e.target.value)}
                  placeholder="ইংরেজি নাম (ঐচ্ছিক)"
                  className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
                <select
                  value={newTplCategory}
                  onChange={(e) =>
                    setNewTplCategory(e.target.value as DocumentCategoryCode)
                  }
                  className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                >
                  {(Object.keys(CATEGORY_LABELS) as DocumentCategoryCode[]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat].nameBn}
                      </option>
                    )
                  )}
                </select>
                <select
                  value={newTplLayout}
                  onChange={(e) =>
                    setNewTplLayout(e.target.value as DocumentLayoutStyle)
                  }
                  className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                >
                  <option value="official_letter">সরকারি পত্র লেআউট (Official Letter)</option>
                  <option value="office_order">অফিস আদেশ লেআউট (Office Order)</option>
                  <option value="notification">প্রজ্ঞাপন লেআউট (Notification)</option>
                  <option value="circular">পরিপত্র লেআউট (Circular)</option>
                  <option value="do_letter">আধা-সরকারি পত্র লেআউট (D.O. Letter)</option>
                  <option value="meeting_notice">সভার নোটিশ লেআউট</option>
                  <option value="meeting_minutes">সভার কার্যবিবরণী লেআউট</option>
                  <option value="certificate">প্রত্যয়নপত্র / NOC লেআউট</option>
                </select>
                <input
                  type="text"
                  value={newTplSampleSub}
                  onChange={(e) => setNewTplSampleSub(e.target.value)}
                  placeholder="নমুনা বিষয়"
                  className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded sm:col-span-2"
                />
              </div>
              <textarea
                rows={2}
                value={newTplDescription}
                onChange={(e) => setNewTplDescription(e.target.value)}
                placeholder="সংক্ষিপ্ত বিবরণ ও উদ্দেশ্য"
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
              <textarea
                rows={2}
                value={newTplRules}
                onChange={(e) => setNewTplRules(e.target.value)}
                placeholder="খসড়া প্রণয়ন বিধি (AI এই নিয়ম মেনে পত্র লিখবে)"
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
              <textarea
                rows={3}
                value={newTplSampleBody}
                onChange={(e) => setNewTplSampleBody(e.target.value)}
                placeholder="নমুনা মূল বক্তব্য বা নির্দেশনা"
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!newTplNameBn.trim()) return;
                    const created: DocumentTypeConfig = {
                      id: `custom_tpl_${Date.now()}`,
                      nameBn: newTplNameBn.trim(),
                      nameEn: newTplNameEn.trim() || 'Custom Official Template',
                      category: newTplCategory,
                      categoryNameBn: CATEGORY_LABELS[newTplCategory].nameBn,
                      description:
                        newTplDescription.trim() || 'কাস্টম সরকারি পত্র টেমপ্লেট',
                      layoutStyle: newTplLayout,
                      requiresRecipient: newTplLayout === 'official_letter' || newTplLayout === 'do_letter',
                      allowsMultipleRecipients: true,
                      requiresSubject: newTplLayout !== 'notification',
                      requiresReference: false,
                      requiresSalutation: newTplLayout === 'official_letter' || newTplLayout === 'do_letter',
                      defaultSalutation:
                        newTplLayout === 'official_letter'
                          ? 'মহোদয়,'
                          : newTplLayout === 'do_letter'
                          ? 'প্রিয় মহোদয়,'
                          : '',
                      defaultClosing:
                        newTplLayout === 'official_letter'
                          ? 'আপনার অনুগত,'
                          : newTplLayout === 'do_letter'
                          ? 'আপনার বিশ্বস্ত,'
                          : '',
                      defaultDistributionHeading:
                        'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে:',
                      mandatoryFields: ['header', 'subject', 'mainBody', 'signature'],
                      optionalFields: ['memoNumber', 'date', 'recipients', 'distribution'],
                      draftingRules:
                        newTplRules.trim() ||
                        'প্রমিত সরকারি পত্রের কাঠামো ও দাপ্তরিক ভাষা অনুসরণ করুন।',
                      sampleSubject: newTplSampleSub.trim(),
                      sampleBodyPrompt: newTplSampleBody.trim(),
                      isActive: true,
                      isCustom: true,
                    };
                    await onSaveCustomTemplate(created);
                    setTemplateSaveBanner(
                      `নতুন টেমপ্লেট "${created.nameBn}" সফলভাবে সংরক্ষণ করা হয়েছে।`
                    );
                    setShowNewTemplateModal(false);
                    setNewTplNameBn('');
                  }}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded cursor-pointer"
                >
                  টেমপ্লেট সংরক্ষণ করুন
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewTemplateModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 bg-slate-200 rounded cursor-pointer"
                >
                  বাতিল
                </button>
              </div>
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                সকল ক্যাটাগরি
              </button>
              {(Object.keys(CATEGORY_LABELS) as DocumentCategoryCode[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {CATEGORY_LABELS[cat].nameBn.split('.')[1]?.trim() ||
                    CATEGORY_LABELS[cat].nameBn}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="টেমপ্লেট খুঁজুন..."
              className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md w-full sm:w-64"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredTemplates.map((tpl) => {
              const modified = isBuiltInModified(tpl);
              const isInspectingThis = inspectingTemplate?.id === tpl.id;
              const isEditingThis = editingTemplate?.id === tpl.id;

              return (
                <div
                  key={tpl.id}
                  className={`p-4 border rounded-lg flex flex-col justify-between space-y-3 transition-colors ${
                    isInspectingThis || isEditingThis
                      ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20'
                      : tpl.isActive
                      ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      : 'border-slate-200 bg-slate-50 opacity-60'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">
                        {tpl.categoryNameBn} · {tpl.nameEn}
                      </span>
                      {(modified || tpl.isCustom || tpl.isFormatLocked) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                          {tpl.isFormatLocked &&
                            (tpl.finalizedMethod === 'image' ? (
                              <ImageIcon className="w-3 h-3" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            ))}
                          <span>
                            {tpl.isFormatLocked
                              ? tpl.finalizedMethod === 'image'
                                ? 'ছবি থেকে চূড়ান্তকৃত'
                                : tpl.finalizedMethod === 'alt_upload'
                                ? 'ফাইল থেকে চূড়ান্তকৃত'
                                : 'A4 লককৃত'
                              : tpl.isCustom
                              ? 'কাস্টম'
                              : 'সম্পাদিত'}
                          </span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {tpl.nameBn}
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {tpl.description}
                    </p>

                    {/* Quick Format & Drafting Summary Box */}
                    <div className="p-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded text-[11px] space-y-1">
                      <p className="text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">ফরম্যাট লেআউট:</span>{' '}
                        {LAYOUT_STYLE_METADATA[tpl.layoutStyle]?.labelBn || tpl.layoutStyle}
                      </p>
                      {tpl.sampleSubject && (
                        <p className="text-slate-600 dark:text-slate-400 line-clamp-1">
                          <span className="font-semibold">নমুনা বিষয়:</span> {tpl.sampleSubject}
                        </p>
                      )}
                      <p className="text-slate-500 dark:text-slate-400 line-clamp-2">
                        <span className="font-semibold">গঠন বিধি:</span> {tpl.draftingRules}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {/* Row 1: 2 Options to Create Preview Letter ((a) Blueprint Rules or (b) Uploaded Picture + AI) + Alternative Upload */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => openTemplateEditor(tpl, 'blueprint')}
                        className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold border rounded transition-colors cursor-pointer ${
                          isEditingThis && editingTemplateMethod === 'blueprint'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'text-emerald-900 dark:text-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100'
                        }`}
                        title="(ক) ধাপে ধাপে ব্লুপ্রিন্ট সম্পাদনা, সংরক্ষণ ও প্রিভিউ পত্র তৈরি করুন"
                      >
                        <Layers className="w-3 h-3 shrink-0" />
                        <span className="truncate">(ক) ব্লুপ্রিন্ট প্রিভিউ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openTemplateEditor(tpl, 'image')}
                        className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold border rounded transition-colors cursor-pointer ${
                          isEditingThis && editingTemplateMethod === 'image'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:border-emerald-600'
                        }`}
                        title="(খ) নমুনা ছবি আপলোড করে এআই দিয়ে প্রিভিউ পত্র তৈরি করুন"
                      >
                        <ImageIcon className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">(খ) ছবি ও এআই প্রিভিউ</span>
                      </button>
                    </div>

                    {/* Row 2: Quick Format Inspector + Alternative Upload Option */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingBlueprint(false);
                          setInspectingTemplate(isInspectingThis ? null : tpl);
                        }}
                        className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                          isInspectingThis
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-800 dark:text-emerald-200 font-semibold'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-600'
                        }`}
                      >
                        <Eye className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>
                          {isInspectingThis ? 'গঠন লুকান' : 'ফরম্যাট গঠন দেখুন'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openTemplateEditor(tpl, 'alt_upload')}
                        className={`inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                          isEditingThis && editingTemplateMethod === 'alt_upload'
                            ? 'bg-emerald-700 text-white border-emerald-700 font-semibold'
                            : 'text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:border-emerald-600'
                        }`}
                        title="বিকল্প আপলোড অপশন (ফরম্যাট ফাইল / ব্লুপ্রিন্ট টেক্সট / ছবি আপলোড)"
                      >
                        <FileUp className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>বিকল্প আপলোড</span>
                      </button>
                    </div>

                    {/* Row 3: Primary Action (Use Template) + Active Toggle */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onUseTemplate(tpl)}
                        className="flex-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer text-center"
                      >
                        এই ফরম্যাটে পত্র তৈরি করুন
                      </button>
                      {(isAdmin || tpl.isCustom || modified) && (
                        <button
                          type="button"
                          onClick={() => onToggleTemplateActive(tpl.id)}
                          className="text-xs text-slate-500 hover:underline cursor-pointer shrink-0"
                        >
                          {tpl.isActive ? 'নিষ্ক্রিয়' : 'সক্রিয়'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  /* SECRETARIAT INSTRUCTIONS & RAG KNOWLEDGE BASE */
  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              সচিবালয় নির্দেশমালা ও রেফারেন্স জ্ঞানভাণ্ডার (Secretariat Instructions RAG Library)
            </h2>
            <p className="text-xs text-slate-500">
              পত্র তৈরির সময় Gemini AI স্বয়ংক্রিয়ভাবে এই যাচাইকৃত নির্দেশমালা ও নমুনাসমূহ অনুসরণ করে।
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowNewRuleModal(!showNewRuleModal)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন নির্দেশমালা / পরিপত্র আপলোড</span>
            </button>
          )}
        </div>

        {showNewRuleModal && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">নতুন সরকারি নির্দেশমালা বা নমুনা সংযোজন</h3>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 rounded cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>টেক্সট / রেফারেন্স ফাইল ইমপোর্ট</span>
                <input
                  type="file"
                  accept=".txt,.md,.json,.csv"
                  onChange={handleFileUploadToRule}
                  className="hidden"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={newRuleNum}
                onChange={(e) => setNewRuleNum(e.target.value)}
                placeholder="নির্দেশনা বা অনুচ্ছেদ নম্বর (যেমন: নির্দেশনা ৮৫)"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 rounded"
              />
              <input
                type="text"
                value={newRuleTitle}
                onChange={(e) => setNewRuleTitle(e.target.value)}
                placeholder="শিরোনাম *"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 rounded sm:col-span-2"
              />
              <input
                type="text"
                value={newRuleSource}
                onChange={(e) => setNewRuleSource(e.target.value)}
                placeholder="উৎস গ্রন্থ / পরিপত্র"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 rounded"
              />
              <input
                type="text"
                value={newRuleVersion}
                onChange={(e) => setNewRuleVersion(e.target.value)}
                placeholder="সংস্করণ"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 rounded"
              />
              <input
                type="text"
                value={newRuleDate}
                onChange={(e) => setNewRuleDate(e.target.value)}
                placeholder="কার্যকর তারিখ"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 rounded"
              />
            </div>
            <textarea
              rows={5}
              value={newRuleContent}
              onChange={(e) => setNewRuleContent(e.target.value)}
              placeholder="নির্দেশমালার বিস্তারিত বিবরণ বা অনুমোদিত খসড়া বিধি লিখুন..."
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 rounded"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (!newRuleTitle.trim() || !newRuleContent.trim()) return;
                  await onSaveKnowledgeRule({
                    id: `rule_${Date.now()}`,
                    instructionNumber: newRuleNum.trim() || 'বিশেষ নির্দেশনা',
                    title: newRuleTitle.trim(),
                    category: newRuleCategory,
                    sourceTitle: newRuleSource,
                    effectiveDate: newRuleDate,
                    version: newRuleVersion,
                    content: newRuleContent.trim(),
                    applicableDocumentTypes: ['ALL'],
                    isActive: true,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  });
                  setShowNewRuleModal(false);
                  setNewRuleTitle('');
                  setNewRuleContent('');
                }}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded cursor-pointer"
              >
                জ্ঞানভাণ্ডারে যুক্ত করুন
              </button>
              <button
                type="button"
                onClick={() => setShowNewRuleModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 bg-slate-200 rounded cursor-pointer"
              >
                বাতিল
              </button>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {knowledgeRules.map((rule) => (
            <div
              key={rule.id}
              className={`p-4 border rounded-lg space-y-2 ${
                rule.isActive
                  ? 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                  : 'border-slate-200 opacity-55'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-400">
                    {rule.instructionNumber}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {rule.title}
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span>উৎস: {rule.sourceTitle}</span>
                  <span>·</span>
                  <span>সংস্করণ: {rule.version}</span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onToggleRuleActive(rule.id)}
                      className="text-emerald-700 hover:underline cursor-pointer"
                    >
                      {rule.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                    </button>
                  )}
                </div>
              </div>
              <pre className="whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300 font-bengali-sans leading-relaxed">
                {rule.content}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* 3. SETTINGS & USER GUIDE PANELS */
export const SettingsAndHelpPanel: React.FC<{
  mode: 'settings' | 'help';
  settings: AppSettings;
  headers: OfficeHeaderProfile[];
  signatures: SignatureProfile[];
  onUpdateSettings: (newSettings: AppSettings) => Promise<void>;
}> = ({ mode, settings, headers, signatures, onUpdateSettings }) => {
  if (mode === 'help') {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            ব্যবহার নির্দেশিকা ও সহায়তা (User Guide & Official Drafting Manual)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            সরকারি পত্র সহায়ক (Government Document Assistant) ব্যবহারের ধাপসমূহ ও গোপনীয়তা নীতিমালা।
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              ১. কণ্ঠস্বর (Voice) বা সাধারণ বাংলায় পত্র তৈরির নিয়ম
            </h3>
            <p>
              আপনাকে জটিল দাপ্তরিক পরিভাষা মুখস্থ রাখতে হবে না। যেকোনো ইনপুট বক্সের পাশে{' '}
              <strong>&ldquo;কথা বলুন&rdquo;</strong> বাটনে ক্লিক করে স্বাভাবিক বাংলায় আপনার নির্দেশনা বলুন।
              যেমন: <em>&ldquo;মহাপরিচালক স্বাস্থ্য অধিদপ্তর বরাবর আমাদের হাসপাতালের ২টি ইসিজি মেশিন সরবরাহের জন্য চিঠি লেখো।&rdquo;</em>
            </p>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              ২. এআই আচরণবিধি ও তথ্যের নির্ভুলতা
            </h3>
            <p>
              এই সিস্টেম কখনোই কোনো কাল্পনিক সরকারি বিধি, স্মারক নম্বর, তারিখ, নাম বা পদবি বানিয়ে লেখে না। কোনো অত্যাবশ্যকীয় তথ্য অনুপস্থিত থাকলে এআই হলুদ সতর্কবার্তার মাধ্যমে আপনাকে তা পূরণের অনুরোধ জানাবে।
            </p>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              ৩. অংশভিত্তিক পরিমার্জন ও সংস্করণ ইতিহাস
            </h3>
            <p>
              <strong>&ldquo;উন্নত অনুচ্ছেদ ও এআই এডিটর&rdquo;</strong> ট্যাবে গিয়ে আপনি এক ক্লিকে ভাষা আরও মার্জিত, সংক্ষিপ্ত বা বিস্তারিত করতে পারবেন। শুধু বিষয় পরিবর্তন করলে মূল পত্র বা অনুলিপি অপরিবর্তিত থাকবে। Undo/Redo বাটনের মাধ্যমে পূর্বের যেকোনো সংস্করণে ফিরে যাওয়া যাবে।
            </p>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              ৪. DOCX ও PDF ডাউনলোড এবং ক্লাউড নিরাপত্তা
            </h3>
            <p>
              তৈরিকৃত পত্র সরাসরি মাইক্রোসফট ওয়ার্ডে সম্পাদনাযোগ্য <strong>.DOCX</strong> ফাইল হিসেবে অথবা ইউনিকোড বাংলা ফন্টসহ <strong>A4 PDF</strong> হিসেবে ডাউনলোড ও প্রিন্ট করা যায়। আপনার সকল নথি ব্রাউজারের IndexedDB-তে সুরক্ষিত থাকে এবং গুগল অ্যাকাউন্টে লগইন করলে ব্যক্তিগত ক্লাউড স্টোরেজে সিঙ্ক হয়।
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            অ্যাপ্লিকেশন সেটিংস (Settings & Preferences)
          </h2>
          <p className="text-xs text-slate-500">
            ডিফল্ট অফিস হেডার, স্বাক্ষর, বাংলা ফন্ট, ভয়েস ইঞ্জিন ও পৃষ্ঠার মার্জিন নির্ধারণ করুন।
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(new CustomEvent('gov-doc-open-api-key-modal'))
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-emerald-700 text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Provider ও API Key সেটিংস</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
        <div>
          <label className="block font-semibold mb-1.5">ডিফল্ট অফিস হেডার প্রোফাইল</label>
          <select
            value={settings.defaultHeaderId}
            onChange={(e) =>
              onUpdateSettings({ ...settings, defaultHeaderId: e.target.value })
            }
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
          >
            {headers.map((h) => (
              <option key={h.id} value={h.id}>
                {h.profileName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold mb-1.5">ডিফল্ট স্বাক্ষর প্রোফাইল</label>
          <select
            value={settings.defaultSignatureId}
            onChange={(e) =>
              onUpdateSettings({ ...settings, defaultSignatureId: e.target.value })
            }
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
          >
            {signatures.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.designation})
              </option>
            ))}
          </select>
        </div>

        {(() => {
          const resolvedSettingsFonts = resolveDocumentFonts(undefined, settings);
          return (
            <div className="space-y-3 p-3 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1.5">
                    ডিফল্ট বাংলা ফন্ট (Bangla Font)
                  </label>
                  <select
                    value={resolvedSettingsFonts.banglaFont}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        fontFamily: e.target.value,
                        banglaFont: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {BANGLA_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1.5">
                    ডিফল্ট ইংরেজি ফন্ট (English Font)
                  </label>
                  <select
                    value={resolvedSettingsFonts.englishFont}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        englishFont: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {ENGLISH_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(settings.isFontLockedAsDefault)}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      fontFamily: resolvedSettingsFonts.banglaFont,
                      banglaFont: resolvedSettingsFonts.banglaFont,
                      englishFont: resolvedSettingsFonts.englishFont,
                      isFontLockedAsDefault: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>
                  ভবিষ্যতের সকল নতুন পত্রের জন্য এই বাংলা ও ইংরেজি ফন্ট ডিফল্ট হিসেবে লক রাখুন (নতুন পত্রে সর্বদা পরিবর্তন করা যাবে)
                </span>
              </label>
            </div>
          );
        })()}

        <div>
          <label className="block font-semibold mb-1.5">ভয়েস ইনপুট প্রসেসিং পদ্ধতি</label>
          <select
            value={settings.voiceEnginePreference}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                voiceEnginePreference:
                  e.target.value as AppSettings['voiceEnginePreference'],
              })
            }
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
          >
            <option value="browser_with_gemini_fallback">
              ব্রাউজার স্পিচ রিকগনিশন + AI অডিও ফলব্যাক (দ্রুত ও নির্ভরযোগ্য)
            </option>
            <option value="gemini_multimodal_only">
              সরাসরি AI মাল্টিমোডাল অডিও ট্রান্সক্রিপশন (সর্বোচ্চ নির্ভুল বাংলা)
            </option>
          </select>
        </div>

        <div>
          <label className="block font-semibold mb-1.5">ফাইল নামকরণ রীতি (File Naming)</label>
          <select
            value={settings.namingConvention}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                namingConvention: e.target.value as AppSettings['namingConvention'],
              })
            }
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
          >
            <option value="memo_subject">স্মারক নম্বর + বিষয় (Memo_Subject.docx)</option>
            <option value="type_date_subject">পত্রের ধরন + তারিখ + বিষয়</option>
          </select>
        </div>

        <div className="space-y-2 pt-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoInsertCurrentDate}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  autoInsertCurrentDate: e.target.checked,
                })
              }
            />
            <span>নতুন পত্রে স্বয়ংক্রিয়ভাবে আজকের তারিখ বসান</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.cloudSyncEnabled}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  cloudSyncEnabled: e.target.checked,
                })
              }
            />
            <span>লগইন অবস্থায় স্বয়ংক্রিয় ক্লাউড সিঙ্ক্রোনাইজেশন সচল রাখুন</span>
          </label>
        </div>
      </div>

      {/* A4 Page Margins */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-bold mb-3">A4 পৃষ্ঠার মার্জিন (মিলিমিটার - mm)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block mb-1">উপরে (Top mm)</label>
            <input
              type="number"
              value={settings.marginTopMm}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  marginTopMm: Number(e.target.value) || 20,
                })
              }
              className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>
          <div>
            <label className="block mb-1">নিচে (Bottom mm)</label>
            <input
              type="number"
              value={settings.marginBottomMm}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  marginBottomMm: Number(e.target.value) || 20,
                })
              }
              className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>
          <div>
            <label className="block mb-1">বামে (Left mm)</label>
            <input
              type="number"
              value={settings.marginLeftMm}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  marginLeftMm: Number(e.target.value) || 25,
                })
              }
              className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>
          <div>
            <label className="block mb-1">ডানে (Right mm)</label>
            <input
              type="number"
              value={settings.marginRightMm}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  marginRightMm: Number(e.target.value) || 20,
                })
              }
              className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
