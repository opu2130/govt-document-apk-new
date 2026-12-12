/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  FilePlus2,
  FolderOpen,
  FileEdit,
  LayoutTemplate,
  Building2,
  History,
  BookOpen,
  Settings,
  HelpCircle,
  Search,
  Cloud,
  RefreshCw,
  LogIn,
  LogOut,
  FileDown,
  Trash2,
  Edit3,
  Copy,
  Menu,
  X,
  ScanText,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './firebase';
import {
  GeneratedDocumentData,
  OfficeHeaderProfile,
  SignatureProfile,
  DocumentTypeConfig,
  SecretariatKnowledgeRule,
  AppSettings,
  DocumentCategoryCode,
  SyncStatus,
  ReplyLetterPrefill,
} from './types';
import {
  CATEGORY_LABELS,
  INITIAL_DOCUMENT_TYPES,
  DEFAULT_OFFICE_HEADERS,
  DEFAULT_SIGNATURES,
  INITIAL_KNOWLEDGE_RULES,
  DEFAULT_APP_SETTINGS,
  toBengaliDigits,
} from './constants';
import {
  loadAllLocalState,
  saveDocumentsLocal,
  saveHeadersLocal,
  saveSignaturesLocal,
  saveCustomTemplatesLocal,
  saveKnowledgeRulesLocal,
  saveSettingsLocal,
  syncDocumentToCloud,
  deleteDocumentFromCloud,
  syncHeaderToCloud,
  deleteHeaderFromCloud,
  syncSignatureToCloud,
  deleteSignatureFromCloud,
  syncTemplateToCloud,
  deleteTemplateFromCloud,
  fetchAllFromCloud,
  getMergedDocumentTypes,
  classifyCloudSyncError,
} from './services/storageService';
import { DocumentWorkspace } from './components/DocumentWorkspace';
import { DocxPreviewModal } from './components/DocxPreviewModal';
import {
  OfficeHeadersManager,
  KnowledgeAndTemplatesManager,
  SettingsAndHelpPanel,
} from './components/ManagementPanels';
import { LetterOcrConverterPanel } from './components/LetterOcrConverterPanel';
import { ApiKeySettingsModal } from './components/ApiKeySettingsModal';
import {
  AI_PROVIDER_PRESETS,
  BYOK_CHANGE_EVENT,
  ByokAiConfig,
  OPEN_API_KEY_MODAL_EVENT,
  getStoredByokConfig,
} from './services/webAiService';

type NavView =
  | 'dashboard'
  | 'new_document'
  | 'ocr_converter'
  | 'past_documents'
  | 'drafts'
  | 'templates'
  | 'headers'
  | 'history'
  | 'knowledge'
  | 'settings'
  | 'help';

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Persistent Data State
  const [documents, setDocuments] = useState<GeneratedDocumentData[]>([]);
  const documentsRef = useRef<GeneratedDocumentData[]>([]);
  const [headers, setHeaders] = useState<OfficeHeaderProfile[]>(DEFAULT_OFFICE_HEADERS);
  const [signatures, setSignatures] = useState<SignatureProfile[]>(DEFAULT_SIGNATURES);
  const [customTemplates, setCustomTemplates] = useState<DocumentTypeConfig[]>([]);
  const [knowledgeRules, setKnowledgeRules] =
    useState<SecretariatKnowledgeRule[]>(INITIAL_KNOWLEDGE_RULES);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  // Active Editing Document / Template Selection
  const [editingDoc, setEditingDoc] = useState<GeneratedDocumentData | null>(null);
  const [preselectedType, setPreselectedType] = useState<DocumentTypeConfig | null>(null);
  const [replyPrefill, setReplyPrefill] = useState<ReplyLetterPrefill | null>(null);
  const [docxPreviewDoc, setDocxPreviewDoc] = useState<GeneratedDocumentData | null>(null);

  // BYOK Multi-Provider API Key State
  const [byokConfig, setByokConfig] = useState<ByokAiConfig | null>(() =>
    getStoredByokConfig()
  );
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(
    () => !getStoredByokConfig()
  );
  const [apiKeyModalNotice, setApiKeyModalNotice] = useState<string | null>(null);

  useEffect(() => {
    const onConfigChanged = () => setByokConfig(getStoredByokConfig());
    const onOpenModal = (ev: Event) => {
      const customEv = ev as CustomEvent<{ message?: string }>;
      setApiKeyModalNotice(customEv.detail?.message || null);
      setIsApiKeyModalOpen(true);
    };
    window.addEventListener(BYOK_CHANGE_EVENT, onConfigChanged);
    window.addEventListener(OPEN_API_KEY_MODAL_EVENT, onOpenModal);
    return () => {
      window.removeEventListener(BYOK_CHANGE_EVENT, onConfigChanged);
      window.removeEventListener(OPEN_API_KEY_MODAL_EVENT, onOpenModal);
    };
  }, []);

  // Auth & Cloud Sync State
  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [retryingDocId, setRetryingDocId] = useState<string | null>(null);
  const [syncBanner, setSyncBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
    canRetry?: boolean;
    retryDocId?: string;
  } | null>(null);

  // Dashboard Search, Filter & Sort State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');

  const allDocumentTypes = getMergedDocumentTypes(customTemplates);
  const isAdmin = Boolean(user && user.email === 'opu2130@gmail.com');

  const commitDocuments = async (
    updater: (prev: GeneratedDocumentData[]) => GeneratedDocumentData[]
  ): Promise<GeneratedDocumentData[]> => {
    const next = updater(documentsRef.current);
    documentsRef.current = next;
    setDocuments(next);
    await saveDocumentsLocal(next);
    return next;
  };

  const getDocSyncStatus = (docItem: GeneratedDocumentData): SyncStatus => {
    if (docItem.syncStatus) return docItem.syncStatus;
    return docItem.syncedToCloud ? 'synced' : 'local_only';
  };

  const getSyncStatusMeta = (
    status: SyncStatus
  ): { label: string; className: string } => {
    switch (status) {
      case 'synced':
        return {
          label: 'Cloud Sync সফল',
          className:
            'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
        };
      case 'pending':
        return {
          label: 'Sync Pending',
          className:
            'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
        };
      case 'failed':
        return {
          label: 'Sync ব্যর্থ',
          className:
            'text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800',
        };
      case 'local_only':
      default:
        return {
          label: 'স্থানীয়ভাবে সংরক্ষিত',
          className:
            'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
        };
    }
  };

  useEffect(() => {
    testFirestoreConnection();
    loadAllLocalState().then((local) => {
      documentsRef.current = local.documents;
      setDocuments(local.documents);
      setHeaders(local.headers);
      setSignatures(local.signatures);
      setCustomTemplates(local.customTemplates);
      setKnowledgeRules(local.knowledgeRules);
      setSettings(local.settings);
    });

    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          setIsSyncing(true);
          const cloud = await fetchAllFromCloud();
          if (cloud.cloudDocs.length > 0) {
            await commitDocuments((prev) => {
              const map = new Map<string, GeneratedDocumentData>();
              prev.forEach((d) => map.set(d.id, d));
              cloud.cloudDocs.forEach((cd) => {
                const existing = map.get(cd.id);
                // Never overwrite unsynced/newer local edits
                const localIsNewer =
                  existing &&
                  new Date(existing.updatedAt).getTime() > new Date(cd.updatedAt).getTime();
                const localHasPendingOrFailed =
                  existing &&
                  (existing.syncStatus === 'pending' || existing.syncStatus === 'failed');
                if (!existing || (!localIsNewer && !localHasPendingOrFailed)) {
                  const preservedSignature =
                    !cd.signature?.signatureImageDataUrl &&
                    existing?.signature?.signatureImageDataUrl &&
                    existing.signature.id === cd.signature?.id
                      ? {
                          ...cd.signature,
                          signatureImageDataUrl: existing.signature.signatureImageDataUrl,
                          authorizeSignatureImage: existing.signature.authorizeSignatureImage,
                        }
                      : cd.signature;
                  map.set(cd.id, {
                    ...cd,
                    banglaFont: cd.banglaFont || existing?.banglaFont,
                    englishFont: cd.englishFont || existing?.englishFont,
                    signature: preservedSignature,
                  });
                }
              });
              return Array.from(map.values());
            });
          }
          if (cloud.cloudHeaders.length > 0) {
            setHeaders((prev) => {
              const map = new Map<string, OfficeHeaderProfile>();
              prev.forEach((h) => map.set(h.id, h));
              cloud.cloudHeaders.forEach((ch) => {
                const existing = map.get(ch.id);
                map.set(ch.id, {
                  ...ch,
                  logoDataUrl: ch.logoDataUrl || existing?.logoDataUrl,
                });
              });
              const merged = Array.from(map.values());
              saveHeadersLocal(merged);
              return merged;
            });
          }
          if (cloud.cloudSignatures.length > 0) {
            setSignatures((prev) => {
              const map = new Map<string, SignatureProfile>();
              prev.forEach((s) => map.set(s.id, s));
              cloud.cloudSignatures.forEach((cs) => {
                const existing = map.get(cs.id);
                map.set(cs.id, {
                  ...cs,
                  signatureImageDataUrl:
                    cs.signatureImageDataUrl || existing?.signatureImageDataUrl,
                  authorizeSignatureImage:
                    cs.authorizeSignatureImage ?? existing?.authorizeSignatureImage,
                });
              });
              const merged = Array.from(map.values());
              saveSignaturesLocal(merged);
              return merged;
            });
          }
          if (cloud.cloudTemplates && cloud.cloudTemplates.length > 0) {
            setCustomTemplates((prev) => {
              const map = new Map<string, DocumentTypeConfig>();
              prev.forEach((t) => map.set(t.id, t));
              cloud.cloudTemplates.forEach((ct) => map.set(ct.id, ct));
              const merged = Array.from(map.values());
              saveCustomTemplatesLocal(merged);
              return merged;
            });
          }
        } catch (err) {
          const classified = classifyCloudSyncError(err);
          console.warn('Initial cloud sync check warning:', classified.technicalDetail);
          setSyncBanner({
            type: 'error',
            message: classified.messageBn,
            canRetry: true,
          });
        } finally {
          setIsSyncing(false);
        }
      }
    });
    return () => unsub();
  }, []);

  const handleManualCloudSync = async () => {
    if (!user) {
      setSyncBanner({
        type: 'error',
        message:
          'প্রমাণীকরণ ত্রুটি (Authentication Error): ক্লাউড সিঙ্কের জন্য অনুগ্রহ করে প্রথমে গুগল অ্যাকাউন্টে সাইন ইন করুন।',
        canRetry: false,
      });
      return;
    }

    setIsSyncing(true);
    setSyncBanner({
      type: 'info',
      message: 'Sync Pending: স্থানীয় নথিসমূহ ক্লাউডে সিঙ্ক করা হচ্ছে...',
    });

    let failedCount = 0;
    let firstFailure: ReturnType<typeof classifyCloudSyncError> | null = null;
    const syncedDocIds = new Set<string>();
    const failedDocErrors = new Map<string, string>();

    try {
      const currentDocs = [...documentsRef.current];
      for (const docItem of currentDocs) {
        try {
          await syncDocumentToCloud({
            ...docItem,
            ownerUid: user.uid,
            userId: user.uid,
          });
          syncedDocIds.add(docItem.id);
        } catch (err) {
          failedCount++;
          const classified = classifyCloudSyncError(err);
          if (!firstFailure) firstFailure = classified;
          failedDocErrors.set(docItem.id, classified.messageBn);
        }
      }

      for (const hItem of headers) {
        try {
          await syncHeaderToCloud(hItem);
        } catch (err) {
          console.warn('Header sync warning:', err);
        }
      }
      for (const sItem of signatures) {
        try {
          await syncSignatureToCloud(sItem);
        } catch (err) {
          console.warn('Signature sync warning:', err);
        }
      }
      for (const tplItem of customTemplates) {
        try {
          await syncTemplateToCloud(tplItem);
        } catch (err) {
          console.warn('Template sync warning:', err);
        }
      }

      let cloudDocs: GeneratedDocumentData[] = [];
      try {
        const cloud = await fetchAllFromCloud();
        cloudDocs = cloud.cloudDocs;
      } catch (err) {
        if (!firstFailure) firstFailure = classifyCloudSyncError(err);
      }

      await commitDocuments((prev) => {
        const map = new Map<string, GeneratedDocumentData>();
        prev.forEach((d) => {
          if (syncedDocIds.has(d.id)) {
            map.set(d.id, {
              ...d,
              ownerUid: user.uid,
              userId: user.uid,
              syncedToCloud: true,
              syncStatus: 'synced',
              lastSyncError: undefined,
            });
          } else if (failedDocErrors.has(d.id)) {
            map.set(d.id, {
              ...d,
              ownerUid: user.uid,
              userId: user.uid,
              syncedToCloud: false,
              syncStatus: 'failed',
              lastSyncError: failedDocErrors.get(d.id),
            });
          } else {
            map.set(d.id, d);
          }
        });
        // Merge cloud docs without deleting or overwriting newer/unsynced local docs
        cloudDocs.forEach((cd) => {
          const localDoc = map.get(cd.id);
          if (
            !localDoc ||
            (localDoc.syncStatus !== 'failed' &&
              localDoc.syncStatus !== 'pending' &&
              new Date(cd.updatedAt).getTime() > new Date(localDoc.updatedAt).getTime())
          ) {
            const preservedSignature =
              !cd.signature?.signatureImageDataUrl &&
              localDoc?.signature?.signatureImageDataUrl &&
              localDoc.signature.id === cd.signature?.id
                ? {
                    ...cd.signature,
                    signatureImageDataUrl: localDoc.signature.signatureImageDataUrl,
                    authorizeSignatureImage: localDoc.signature.authorizeSignatureImage,
                  }
                : cd.signature;
            map.set(cd.id, {
              ...cd,
              banglaFont: cd.banglaFont || localDoc?.banglaFont,
              englishFont: cd.englishFont || localDoc?.englishFont,
              signature: preservedSignature,
            });
          }
        });
        return Array.from(map.values());
      });

      if (failedCount > 0 && firstFailure) {
        setSyncBanner({
          type: 'error',
          message: `Sync ব্যর্থ (${toBengaliDigits(failedCount)}টি পত্র): ${firstFailure.messageBn}`,
          canRetry: true,
        });
      } else if (firstFailure) {
        setSyncBanner({
          type: 'error',
          message: firstFailure.messageBn,
          canRetry: true,
        });
      } else {
        setSyncBanner({
          type: 'success',
          message: 'Cloud Sync সফল: সকল নথি নিরাপদে ক্লাউড ও স্থানীয় স্টোরেজে সমন্বিত হয়েছে।',
        });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // Retry syncing a single document without touching or erasing local data
  const handleRetrySyncDocument = async (docId: string) => {
    const targetDoc = documentsRef.current.find((d) => d.id === docId);
    if (!targetDoc) return;

    if (!user) {
      setSyncBanner({
        type: 'error',
        message:
          'প্রমাণীকরণ ত্রুটি (Authentication Error): ক্লাউড সিঙ্কের জন্য অনুগ্রহ করে প্রথমে গুগল অ্যাকাউন্টে সাইন ইন করুন।',
        canRetry: false,
      });
      return;
    }

    setRetryingDocId(docId);
    await commitDocuments((prev) =>
      prev.map((d) =>
        d.id === docId ? { ...d, syncStatus: 'pending', lastSyncError: undefined } : d
      )
    );
    setSyncBanner({
      type: 'info',
      message: 'Sync Pending: পত্রটি পুনরায় ক্লাউডে সিঙ্ক করা হচ্ছে...',
    });

    try {
      await syncDocumentToCloud({
        ...targetDoc,
        ownerUid: user.uid,
        userId: user.uid,
      });
      await commitDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                ownerUid: user.uid,
                userId: user.uid,
                syncedToCloud: true,
                syncStatus: 'synced',
                lastSyncError: undefined,
              }
            : d
        )
      );
      setSyncBanner({
        type: 'success',
        message: 'Cloud Sync সফল: পত্রটি সফলভাবে ক্লাউড ডাটাবেসে সংরক্ষিত হয়েছে।',
      });
    } catch (err) {
      const classified = classifyCloudSyncError(err);
      await commitDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                syncedToCloud: false,
                syncStatus: 'failed',
                lastSyncError: classified.messageBn,
              }
            : d
        )
      );
      setSyncBanner({
        type: 'error',
        message: `Sync ব্যর্থ — ${classified.messageBn}`,
        canRetry: true,
        retryDocId: docId,
      });
    } finally {
      setRetryingDocId(null);
    }
  };

  // Save or Update Document (Local IndexedDB first -> wait for Cloud Firestore -> report true status)
  const handleSaveDocument = async (
    docData: GeneratedDocumentData,
    isDraft: boolean,
    options?: { localOnly?: boolean; silent?: boolean }
  ): Promise<{ syncStatus: SyncStatus; errorMessage?: string }> => {
    const shouldSyncCloud = Boolean(
      !options?.localOnly && user && settings.cloudSyncEnabled
    );

    const baseDoc: GeneratedDocumentData = {
      ...docData,
      ownerUid: user?.uid || docData.ownerUid,
      userId: user?.uid || docData.userId,
      status: isDraft ? 'draft' : 'final',
      updatedAt: new Date().toISOString(),
      syncedToCloud: false,
      syncStatus: shouldSyncCloud ? 'pending' : 'local_only',
      lastSyncError: undefined,
    };

    // 1. Always preserve locally first (never loses user data)
    await commitDocuments((prev) => [
      baseDoc,
      ...prev.filter((d) => d.id !== baseDoc.id),
    ]);

    if (!shouldSyncCloud) {
      if (!options?.silent) {
        setSyncBanner({
          type: 'info',
          message: isDraft
            ? 'স্থানীয়ভাবে সংরক্ষিত: খসড়া পত্রটি আপনার ব্রাউজারে নিরাপদে সংরক্ষিত হয়েছে।'
            : 'স্থানীয়ভাবে সংরক্ষিত: চূড়ান্ত পত্রটি আপনার ব্রাউজারে নিরাপদে সংরক্ষিত হয়েছে। ক্লাউড ব্যাকআপের জন্য গুগল অ্যাকাউন্টে সাইন ইন করুন।',
        });
      }
      return { syncStatus: 'local_only' };
    }

    // 2. Wait for Firestore write to finish before reporting success or failure
    if (!options?.silent) {
      setSyncBanner({
        type: 'info',
        message: 'Sync Pending: পত্রটি স্থানীয়ভাবে সংরক্ষিত হয়েছে, ক্লাউড সিঙ্ক চলছে...',
      });
    }

    try {
      await syncDocumentToCloud(baseDoc);
      const syncedDoc: GeneratedDocumentData = {
        ...baseDoc,
        syncedToCloud: true,
        syncStatus: 'synced',
        lastSyncError: undefined,
      };
      await commitDocuments((prev) => [
        syncedDoc,
        ...prev.filter((d) => d.id !== syncedDoc.id),
      ]);
      if (!options?.silent) {
        setSyncBanner({
          type: 'success',
          message: isDraft
            ? 'Cloud Sync সফল: খসড়া পত্রটি স্থানীয় ও ক্লাউড স্টোরেজে সফলভাবে সংরক্ষিত হয়েছে।'
            : 'Cloud Sync সফল: চূড়ান্ত পত্রটি স্থানীয় ও ক্লাউড স্টোরেজে সফলভাবে সংরক্ষিত হয়েছে।',
        });
      }
      return { syncStatus: 'synced' };
    } catch (err) {
      const classified = classifyCloudSyncError(err);
      const failedDoc: GeneratedDocumentData = {
        ...baseDoc,
        syncedToCloud: false,
        syncStatus: 'failed',
        lastSyncError: classified.messageBn,
      };
      await commitDocuments((prev) => [
        failedDoc,
        ...prev.filter((d) => d.id !== failedDoc.id),
      ]);
      setSyncBanner({
        type: 'error',
        message: `স্থানীয়ভাবে সংরক্ষিত হয়েছে, তবে Cloud Sync ব্যর্থ — ${classified.messageBn}`,
        canRetry: classified.kind !== 'auth',
        retryDocId: baseDoc.id,
      });
      return { syncStatus: 'failed', errorMessage: classified.messageBn };
    }
  };

  const handleDeleteDocument = async (id: string) => {
    await commitDocuments((prev) => prev.filter((d) => d.id !== id));
    if (user) {
      try {
        await deleteDocumentFromCloud(id);
      } catch (err) {
        const classified = classifyCloudSyncError(err);
        console.warn('Cloud delete warning:', classified.technicalDetail);
      }
    }
  };

  const handleDuplicateDocument = async (docData: GeneratedDocumentData) => {
    const duplicated: GeneratedDocumentData = {
      ...docData,
      id: `doc_copy_${Date.now()}`,
      ownerUid: user?.uid || docData.ownerUid,
      userId: user?.uid || docData.userId,
      title: `${docData.title} (কপি)`,
      subject: `${docData.subject} (কপি)`,
      status: 'draft',
      syncedToCloud: false,
      syncStatus: 'local_only',
      lastSyncError: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await commitDocuments((prev) => [duplicated, ...prev]);
    setEditingDoc(duplicated);
    setActiveView('new_document');
  };

  const startFreshDocument = (docType?: DocumentTypeConfig) => {
    setEditingDoc(null);
    setReplyPrefill(null);
    setPreselectedType(docType || null);
    setActiveView('new_document');
    setMobileMenuOpen(false);
  };

  const openExistingDocument = (docData: GeneratedDocumentData) => {
    setEditingDoc(docData);
    setReplyPrefill(null);
    setPreselectedType(null);
    setActiveView('new_document');
    setMobileMenuOpen(false);
  };

  // Filtered Documents for List Views
  const getFilteredDocuments = (onlyDrafts = false) => {
    return documents
      .filter((d) => {
        if (onlyDrafts && d.status !== 'draft') return false;
        const matchesCat =
          selectedCategory === 'ALL' || d.category === selectedCategory;
        const matchesQuery =
          !searchQuery.trim() ||
          d.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
          d.memoNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
          d.documentTypeName.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesCat && matchesQuery;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        }
        if (sortBy === 'oldest') {
          return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        }
        return (a.subject || a.title).localeCompare(b.subject || b.title, 'bn');
      });
  };

  const navItems: { id: NavView; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'মূল ড্যাশবোর্ড', icon: <FolderOpen className="w-4 h-4" /> },
    { id: 'new_document', label: 'নতুন পত্র তৈরি করুন', icon: <FilePlus2 className="w-4 h-4" /> },
    { id: 'ocr_converter', label: 'পত্র স্ক্যান ও OCR রূপান্তর', icon: <ScanText className="w-4 h-4" /> },
    { id: 'past_documents', label: 'পূর্বে তৈরি পত্রসমূহ', icon: <FolderOpen className="w-4 h-4" /> },
    { id: 'drafts', label: 'খসড়া পত্রসমূহ (Drafts)', icon: <FileEdit className="w-4 h-4" /> },
    { id: 'templates', label: 'সংরক্ষিত টেমপ্লেট ভাণ্ডার', icon: <LayoutTemplate className="w-4 h-4" /> },
    { id: 'headers', label: 'আমার অফিস হেডার ও স্বাক্ষর', icon: <Building2 className="w-4 h-4" /> },
    { id: 'history', label: 'পত্রের ইতিহাস (History)', icon: <History className="w-4 h-4" /> },
    {
      id: 'knowledge',
      label: 'সচিবালয় নির্দেশমালা ও রেফারেন্স',
      icon: <BookOpen className="w-4 h-4" />,
    },
    { id: 'settings', label: 'সেটিংস (Settings)', icon: <Settings className="w-4 h-4" /> },
    { id: 'help', label: 'সহায়তা ও ব্যবহার নির্দেশিকা', icon: <HelpCircle className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 Zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element Brand wordmark (plus mobile menu button on small screens) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded cursor-pointer"
            aria-label="মেনু খুলুন"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <a
            href="#dashboard"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('dashboard');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            সরকারি পত্র সহায়ক
          </a>
        </div>

        {/* Zone 2: 4-5 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'dashboard' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
            }`}
          >
            ড্যাশবোর্ড
          </button>
          <button
            type="button"
            onClick={() => setActiveView('past_documents')}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'past_documents' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
            }`}
          >
            সকল পত্র
          </button>
          <button
            type="button"
            onClick={() => setActiveView('ocr_converter')}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'ocr_converter' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
            }`}
          >
            OCR রূপান্তর
          </button>
          <button
            type="button"
            onClick={() => setActiveView('templates')}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'templates' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
            }`}
          >
            টেমপ্লেট
          </button>
          <button
            type="button"
            onClick={() => setActiveView('headers')}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'headers' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
            }`}
          >
            অফিস হেডার
          </button>
          <button
            type="button"
            onClick={() => setActiveView('knowledge')}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'knowledge' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
            }`}
          >
            নির্দেশমালা
          </button>
        </nav>

        {/* Zone 3: Active Provider Badge / API Settings + Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setApiKeyModalNotice(null);
              setIsApiKeyModalOpen(true);
            }}
            className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              byokConfig
                ? 'text-emerald-900 dark:text-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100'
                : 'text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 hover:bg-amber-100'
            }`}
            title={
              byokConfig
                ? `Active: ${AI_PROVIDER_PRESETS[byokConfig.provider].shortLabel} (${byokConfig.model})`
                : 'API Settings: Set API Key'
            }
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                byokConfig ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
            />
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>
              {byokConfig
                ? `API Settings · ${AI_PROVIDER_PRESETS[byokConfig.provider].shortLabel}`
                : 'API Settings · Set API Key'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => startFreshDocument()}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            + নতুন পত্র তৈরি করুন
          </button>
        </div>
      </header>

      {/* Main Layout: Sidebar + Content Viewport */}
      <div className="flex-1 flex">
        {/* Sidebar Navigation (260px on Desktop) */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 w-64 pt-16' : 'hidden'
          } lg:block lg:w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between`}
        >
          <div className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'new_document') {
                    startFreshDocument();
                  } else {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === item.id
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Cloud Storage & Account Section in Sidebar Footer */}
          <div className="pt-4 mt-6 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                ক্লাউড ও লোকাল স্টোরেজ
              </span>
              <Cloud className="w-4 h-4 text-emerald-700" />
            </div>

            {user ? (
              <div className="space-y-2">
                <p className="text-slate-600 dark:text-slate-400 truncate" title={user.email || ''}>
                  অ্যাকাউন্ট: {user.displayName || user.email}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleManualCloudSync}
                    disabled={isSyncing}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'সিঙ্ক হচ্ছে...' : 'ক্লাউড সিঙ্ক'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 dark:bg-slate-800 rounded cursor-pointer"
                    title="লগআউট"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-500">
                  ব্রাউজারের লোকাল স্টোরেজে (IndexedDB) স্বয়ংক্রিয়ভাবে সংরক্ষিত। ক্লাউড ব্যাকআপের জন্য সাইন ইন করুন।
                </p>
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>গুগল ক্লাউডে সাইন ইন</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] mx-auto w-full space-y-6">
          {!byokConfig && (
            <div className="bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-emerald-950 dark:text-emerald-100">
                    স্বাগতম! এআই পত্র তৈরি ও OCR ব্যবহার শুরু করতে আপনার নিজস্ব API Key যোগ করুন
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                    Google AI Studio থেকে সম্পূর্ণ বিনামূল্যে Gemini API Key পাওয়া যায় অথবা আপনার OpenAI / Claude API Key ব্যবহার করতে পারেন।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setApiKeyModalNotice(null);
                  setIsApiKeyModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Set API Key</span>
              </button>
            </div>
          )}

          {syncBanner && (
            <div
              className={`px-4 py-2.5 text-xs font-medium rounded-md border flex flex-wrap items-center justify-between gap-2 ${
                syncBanner.type === 'error'
                  ? 'text-red-900 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-800'
                  : syncBanner.type === 'info'
                  ? 'text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800'
                  : 'text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800'
              }`}
            >
              <span>{syncBanner.message}</span>
              <div className="flex items-center gap-2 shrink-0">
                {syncBanner.canRetry && (
                  <button
                    type="button"
                    disabled={isSyncing || Boolean(retryingDocId)}
                    onClick={() => {
                      if (syncBanner.retryDocId) {
                        void handleRetrySyncDocument(syncBanner.retryDocId);
                      } else {
                        void handleManualCloudSync();
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${
                        isSyncing || retryingDocId ? 'animate-spin' : ''
                      }`}
                    />
                    <span>পুনরায় সিঙ্ক (Retry Sync)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSyncBanner(null)}
                  className="hover:underline cursor-pointer"
                >
                  ঠিক আছে
                </button>
              </div>
            </div>
          )}

          {/* VIEW 1: MAIN DASHBOARD */}
          {activeView === 'dashboard' && (
            <div className="space-y-6">
              {/* Hero Welcome & Quick Create Bar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">
                    গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · সচিবালয় নির্দেশমালা ২০১৪ অনুসরণীয়
                  </p>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    সরকারি পত্র সহায়ক (Government Document Assistant)
                  </h1>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
                    কণ্ঠস্বর (Voice) বা সাধারণ বাংলায় নির্দেশনা দিয়ে যেকোনো সরকারি পত্র, অফিস আদেশ, প্রজ্ঞাপন, সভার নোটিশ, কার্যবিবরণী ও স্বাস্থ্য বিভাগীয় দাপ্তরিক নথি তৈরি করুন।
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startFreshDocument()}
                    className="px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                  >
                    + নতুন দাপ্তরিক পত্র তৈরি করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('ocr_converter')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
                  >
                    <ScanText className="w-3.5 h-3.5" />
                    <span>পত্র স্ক্যান / OCR রূপান্তর</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('headers')}
                    className="px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    অফিস হেডার সেটআপ
                  </button>
                </div>
              </div>

              {/* Quick Statistics Strip (Tabular Numerals) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                  <p className="text-xs text-slate-500">মোট তৈরিকৃত পত্র</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">
                    {toBengaliDigits(documents.length)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                  <p className="text-xs text-slate-500">খসড়া পত্র (Drafts)</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">
                    {toBengaliDigits(documents.filter((d) => d.status === 'draft').length)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                  <p className="text-xs text-slate-500">অনুমোদিত ফরম্যাট ভাণ্ডার</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">
                    {toBengaliDigits(allDocumentTypes.filter((t) => t.isActive).length)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                  <p className="text-xs text-slate-500">সংরক্ষিত অফিস হেডার</p>
                  <p className="text-2xl font-bold font-mono-tabular mt-1">
                    {toBengaliDigits(headers.length)}
                  </p>
                </div>
              </div>

              {/* Popular Document Categories Grid */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    পত্রের ধরন নির্বাচন করে সরাসরি শুরু করুন
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView('templates')}
                    className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                  >
                    সকল {toBengaliDigits(allDocumentTypes.length)}টি ফরম্যাট দেখুন →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {allDocumentTypes
                    .filter((t) =>
                      [
                        'gov_letter',
                        'office_order',
                        'do_letter',
                        'meeting_notice',
                        'meeting_minutes',
                        'dghs_letter',
                        'civil_surgeon_letter',
                        'requisition_chahidapotro',
                      ].includes(t.id)
                    )
                    .map((docType) => (
                      <button
                        key={docType.id}
                        type="button"
                        onClick={() => startFreshDocument(docType)}
                        className="text-left p-3.5 border border-slate-200 dark:border-slate-800 hover:border-emerald-600 rounded-lg transition-colors space-y-1 cursor-pointer"
                      >
                        <p className="text-[11px] text-slate-500">
                          {docType.categoryNameBn}
                        </p>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {docType.nameBn}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {docType.description}
                        </p>
                      </button>
                    ))}
                </div>
              </div>

              {/* Recently Created Documents Table with Search & Filter */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    সাম্প্রতিক তৈরিকৃত ও খসড়া পত্রসমূহ
                  </h2>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="বিষয় বা স্মারক দিয়ে খুঁজুন..."
                        className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                    </div>

                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                    >
                      <option value="ALL">সকল ক্যাটাগরি</option>
                      {(Object.keys(CATEGORY_LABELS) as DocumentCategoryCode[]).map(
                        (cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORY_LABELS[cat].nameBn}
                          </option>
                        )
                      )}
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                    >
                      <option value="newest">সর্বশেষ সম্পাদিত</option>
                      <option value="oldest">পুরাতন হতে নতুন</option>
                      <option value="title">বিষয় (বর্ণানুক্রমিক)</option>
                    </select>
                  </div>
                </div>

                {getFilteredDocuments(false).length === 0 ? (
                  <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      এখনো কোনো দাপ্তরিক পত্র সংরক্ষণ করা হয়নি।
                    </p>
                    <button
                      type="button"
                      onClick={() => startFreshDocument()}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
                    >
                      প্রথম সরকারি পত্র তৈরি করুন
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2.5 px-3 font-semibold">বিষয় ও পত্রের ধরন</th>
                          <th className="py-2.5 px-3 font-semibold">স্মারক নম্বর</th>
                          <th className="py-2.5 px-3 font-semibold">অবস্থা ও সিঙ্ক</th>
                          <th className="py-2.5 px-3 font-semibold">সর্বশেষ হালনাগাদ</th>
                          <th className="py-2.5 px-3 font-semibold text-right">কার্যক্রম</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {getFilteredDocuments(false).map((docItem) => {
                          const docSyncStatus = getDocSyncStatus(docItem);
                          const syncMeta = getSyncStatusMeta(docSyncStatus);
                          return (
                            <tr
                              key={docItem.id}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            >
                              <td className="py-3 px-3">
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {docItem.subject || docItem.title}
                                </p>
                                <p className="text-slate-500">
                                  {docItem.documentTypeName} · {docItem.header.officeName}
                                </p>
                              </td>
                              <td className="py-3 px-3 font-mono-tabular">
                                {docItem.memoNumber || '—'}
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex flex-col items-start gap-1">
                                  <span>
                                    {docItem.status === 'final' ? 'চূড়ান্ত' : 'খসড়া (Draft)'}
                                  </span>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded ${syncMeta.className}`}
                                      title={docItem.lastSyncError || syncMeta.label}
                                    >
                                      {syncMeta.label}
                                    </span>
                                    {(docSyncStatus === 'failed' ||
                                      (docSyncStatus === 'local_only' && Boolean(user))) && (
                                      <button
                                        type="button"
                                        disabled={retryingDocId === docItem.id}
                                        onClick={() => handleRetrySyncDocument(docItem.id)}
                                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                      >
                                        <RefreshCw
                                          className={`w-2.5 h-2.5 ${
                                            retryingDocId === docItem.id ? 'animate-spin' : ''
                                          }`}
                                        />
                                        <span>Retry Sync</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono-tabular text-slate-500">
                                {new Date(docItem.updatedAt).toLocaleDateString('bn-BD')}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openExistingDocument(docItem)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>খুলুন</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDocxPreviewDoc(docItem)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-slate-700 dark:text-slate-300 hover:bg-slate-100 rounded cursor-pointer"
                                    title="A4 প্রিভিউ ও DOCX ডাউনলোড"
                                  >
                                    <FileDown className="w-3.5 h-3.5" />
                                    <span>DOCX</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicateDocument(docItem)}
                                    className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                    title="ডুপ্লিকেট করুন"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDocument(docItem.id)}
                                    className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
                                    title="মুছে ফেলুন"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: NEW / EDIT DOCUMENT WORKSPACE */}
          {activeView === 'new_document' && (
            <DocumentWorkspace
              key={
                editingDoc?.id ||
                replyPrefill?.id ||
                preselectedType?.id ||
                'fresh_workspace'
              }
              initialDoc={editingDoc}
              preselectedDocType={preselectedType}
              replyPrefill={replyPrefill}
              documentTypes={allDocumentTypes}
              savedHeaders={headers}
              savedSignatures={signatures}
              knowledgeRules={knowledgeRules}
              settings={settings}
              onUpdateSettings={async (nextSettings) => {
                setSettings(nextSettings);
                await saveSettingsLocal(nextSettings);
              }}
              onSaveDocument={handleSaveDocument}
              onRetrySyncDocument={handleRetrySyncDocument}
              onSaveNewHeader={async (newH) => {
                const exists = headers.some((h) => h.id === newH.id);
                const updated = exists
                  ? headers.map((h) => (h.id === newH.id ? newH : h))
                  : [...headers, newH];
                setHeaders(updated);
                await saveHeadersLocal(updated);
                if (user) {
                  try {
                    await syncHeaderToCloud(newH);
                  } catch (err) {
                    const classified = classifyCloudSyncError(err);
                    setSyncBanner({
                      type: 'error',
                      message: `অফিস হেডার স্থানীয়ভাবে সংরক্ষিত হয়েছে, তবে ক্লাউড সিঙ্ক ব্যর্থ: ${classified.messageBn}`,
                      canRetry: true,
                    });
                  }
                }
              }}
              onSaveNewSignature={async (newS) => {
                const exists = signatures.some((s) => s.id === newS.id);
                const updated = exists
                  ? signatures.map((s) => (s.id === newS.id ? newS : s))
                  : [...signatures, newS];
                setSignatures(updated);
                await saveSignaturesLocal(updated);
                if (user) {
                  try {
                    await syncSignatureToCloud(newS);
                  } catch (err) {
                    const classified = classifyCloudSyncError(err);
                    setSyncBanner({
                      type: 'error',
                      message: `স্বাক্ষর প্রোফাইল স্থানীয়ভাবে সংরক্ষিত হয়েছে, তবে ক্লাউড সিঙ্ক ব্যর্থ: ${classified.messageBn}`,
                      canRetry: true,
                    });
                  }
                }
              }}
              onDeleteSignature={async (sigId) => {
                const updated = signatures.filter((s) => s.id !== sigId);
                setSignatures(updated);
                await saveSignaturesLocal(updated);
                if (user) {
                  try {
                    await deleteSignatureFromCloud(sigId);
                  } catch (err) {
                    console.warn('Cloud signature delete warning:', err);
                  }
                }
              }}
              onDuplicateDocument={handleDuplicateDocument}
            />
          )}

          {/* VIEW 2B: OCR LETTER CONVERTER & REPLY ASSISTANT */}
          {activeView === 'ocr_converter' && (
            <LetterOcrConverterPanel
              settings={settings}
              onReplyToLetter={(prefill) => {
                setEditingDoc(null);
                setPreselectedType(null);
                setReplyPrefill(prefill);
                setActiveView('new_document');
              }}
              onOpenConvertedInWorkspace={(converted) => {
                setReplyPrefill(null);
                setPreselectedType(null);
                setEditingDoc(converted);
                setActiveView('new_document');
              }}
            />
          )}

          {/* VIEW 3 & 4 & 7: PAST DOCUMENTS / DRAFTS / DOCUMENT HISTORY */}
          {(activeView === 'past_documents' ||
            activeView === 'drafts' ||
            activeView === 'history') && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {activeView === 'drafts'
                      ? 'খসড়া পত্রসমূহ (Draft Documents)'
                      : activeView === 'history'
                      ? 'পত্রের ইতিহাস ও সংস্করণ লগ (Document History)'
                      : 'পূর্বে তৈরি সকল পত্রসমূহ'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    যেকোনো সংরক্ষিত পত্র খুলুন, সম্পাদনা করুন অথবা সরাসরি DOCX বা PDF হিসেবে ডাউনলোড করুন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startFreshDocument()}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md cursor-pointer"
                >
                  + নতুন পত্র তৈরি করুন
                </button>
              </div>

              {getFilteredDocuments(activeView === 'drafts').length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  কোনো সংরক্ষিত পত্র পাওয়া যায়নি।
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {getFilteredDocuments(activeView === 'drafts').map((docItem) => {
                    const docSyncStatus = getDocSyncStatus(docItem);
                    const syncMeta = getSyncStatusMeta(docSyncStatus);
                    return (
                      <div
                        key={docItem.id}
                        className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                            <span>{docItem.documentTypeName}</span>
                            <span>·</span>
                            <span>স্মারক: {docItem.memoNumber || 'নির্ধারিত নয়'}</span>
                            <span>·</span>
                            <span>
                              সংস্করণ সংখ্যা: {toBengaliDigits(docItem.versionHistory.length || 1)}
                            </span>
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded ${syncMeta.className}`}
                              title={docItem.lastSyncError || syncMeta.label}
                            >
                              {syncMeta.label}
                            </span>
                            {(docSyncStatus === 'failed' ||
                              (docSyncStatus === 'local_only' && Boolean(user))) && (
                              <button
                                type="button"
                                disabled={retryingDocId === docItem.id}
                                onClick={() => handleRetrySyncDocument(docItem.id)}
                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                <RefreshCw
                                  className={`w-3 h-3 ${
                                    retryingDocId === docItem.id ? 'animate-spin' : ''
                                  }`}
                                />
                                <span>Retry Sync</span>
                              </button>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {docItem.subject || docItem.title}
                          </h3>
                        </div>

                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => openExistingDocument(docItem)}
                          className="px-3 py-1.5 font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
                        >
                          সম্পাদনা / প্রিভিউ
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocxPreviewDoc(docItem)}
                          className="px-2.5 py-1.5 font-medium bg-slate-100 dark:bg-slate-800 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          DOCX ডাউনলোড
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDocument(docItem.id)}
                          className="px-2 py-1.5 text-red-600 hover:underline cursor-pointer"
                        >
                          মুছুন
                        </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* VIEW 5: SAVED TEMPLATES */}
          {activeView === 'templates' && (
            <KnowledgeAndTemplatesManager
              mode="templates"
              documentTypes={allDocumentTypes}
              knowledgeRules={knowledgeRules}
              isAdmin={isAdmin}
              onSaveCustomTemplate={async (tpl) => {
                const updated = [...customTemplates.filter((t) => t.id !== tpl.id), tpl];
                setCustomTemplates(updated);
                await saveCustomTemplatesLocal(updated);
                if (user && settings.cloudSyncEnabled) {
                  try {
                    await syncTemplateToCloud(tpl);
                  } catch (err) {
                    console.warn('Cloud template sync warning:', err);
                  }
                }
              }}
              onResetTemplateToDefault={async (id) => {
                const updated = customTemplates.filter((t) => t.id !== id);
                setCustomTemplates(updated);
                await saveCustomTemplatesLocal(updated);
                if (user && settings.cloudSyncEnabled) {
                  try {
                    await deleteTemplateFromCloud(id);
                  } catch (err) {
                    console.warn('Cloud template reset warning:', err);
                  }
                }
              }}
              onToggleTemplateActive={async (id) => {
                const target = allDocumentTypes.find((t) => t.id === id);
                if (!target) return;
                const toggled = { ...target, isActive: !target.isActive };
                const updated = [
                  ...customTemplates.filter((t) => t.id !== id),
                  toggled,
                ];
                setCustomTemplates(updated);
                await saveCustomTemplatesLocal(updated);
                if (user && settings.cloudSyncEnabled) {
                  try {
                    await syncTemplateToCloud(toggled);
                  } catch (err) {
                    console.warn('Cloud template toggle warning:', err);
                  }
                }
              }}
              onUseTemplate={(tpl) => startFreshDocument(tpl)}
              onSaveKnowledgeRule={async () => {}}
              onToggleRuleActive={async () => {}}
            />
          )}

          {/* VIEW 6: MY OFFICE HEADERS & SIGNATURES */}
          {activeView === 'headers' && (
            <OfficeHeadersManager
              headers={headers}
              signatures={signatures}
              onSaveHeader={async (h) => {
                const updated = [
                  ...headers.filter((item) => item.id !== h.id),
                  h,
                ];
                setHeaders(updated);
                await saveHeadersLocal(updated);
                if (user) await syncHeaderToCloud(h);
              }}
              onDeleteHeader={async (id) => {
                const updated = headers.filter((h) => h.id !== id);
                setHeaders(updated);
                await saveHeadersLocal(updated);
                if (user) await deleteHeaderFromCloud(id);
              }}
              onSetDefaultHeader={async (id) => {
                const updated = headers.map((h) => ({
                  ...h,
                  isDefault: h.id === id,
                }));
                setHeaders(updated);
                await saveHeadersLocal(updated);
                const nextSettings = { ...settings, defaultHeaderId: id };
                setSettings(nextSettings);
                await saveSettingsLocal(nextSettings);
              }}
              onSaveSignature={async (s) => {
                const updated = [
                  ...signatures.filter((item) => item.id !== s.id),
                  s,
                ];
                setSignatures(updated);
                await saveSignaturesLocal(updated);
                if (user) await syncSignatureToCloud(s);
              }}
              onDeleteSignature={async (id) => {
                const updated = signatures.filter((s) => s.id !== id);
                setSignatures(updated);
                await saveSignaturesLocal(updated);
                if (user) {
                  try {
                    await deleteSignatureFromCloud(id);
                  } catch (err) {
                    console.warn('Cloud signature delete warning:', err);
                  }
                }
              }}
              onSetDefaultSignature={async (id) => {
                const updated = signatures.map((s) => ({
                  ...s,
                  isDefault: s.id === id,
                }));
                setSignatures(updated);
                await saveSignaturesLocal(updated);
                const nextSettings = { ...settings, defaultSignatureId: id };
                setSettings(nextSettings);
                await saveSettingsLocal(nextSettings);
              }}
            />
          )}

          {/* VIEW 8: SECRETARIAT INSTRUCTIONS & REFERENCE LIBRARY */}
          {activeView === 'knowledge' && (
            <KnowledgeAndTemplatesManager
              mode="knowledge"
              documentTypes={allDocumentTypes}
              knowledgeRules={knowledgeRules}
              isAdmin={true}
              onSaveCustomTemplate={async () => {}}
              onToggleTemplateActive={async () => {}}
              onUseTemplate={() => {}}
              onSaveKnowledgeRule={async (rule) => {
                const updated = [
                  rule,
                  ...knowledgeRules.filter((r) => r.id !== rule.id),
                ];
                setKnowledgeRules(updated);
                await saveKnowledgeRulesLocal(updated);
              }}
              onToggleRuleActive={async (id) => {
                const updated = knowledgeRules.map((r) =>
                  r.id === id ? { ...r, isActive: !r.isActive } : r
                );
                setKnowledgeRules(updated);
                await saveKnowledgeRulesLocal(updated);
              }}
            />
          )}

          {/* VIEW 9: SETTINGS */}
          {activeView === 'settings' && (
            <SettingsAndHelpPanel
              mode="settings"
              settings={settings}
              headers={headers}
              signatures={signatures}
              onUpdateSettings={async (nextSettings) => {
                setSettings(nextSettings);
                await saveSettingsLocal(nextSettings);
              }}
            />
          )}

          {/* VIEW 10: HELP & USER GUIDE */}
          {activeView === 'help' && (
            <SettingsAndHelpPanel
              mode="help"
              settings={settings}
              headers={headers}
              signatures={signatures}
              onUpdateSettings={async () => {}}
            />
          )}
        </main>
      </div>

      {docxPreviewDoc && (
        <DocxPreviewModal
          docData={docxPreviewDoc}
          settings={settings}
          onClose={() => setDocxPreviewDoc(null)}
          onApplyEditsToDocument={async (updatedDoc) => {
            await handleSaveDocument(
              updatedDoc,
              updatedDoc.status === 'draft'
            );
            setDocxPreviewDoc(updatedDoc);
          }}
        />
      )}

      <ApiKeySettingsModal
        isOpen={isApiKeyModalOpen}
        onClose={() => {
          setIsApiKeyModalOpen(false);
          setApiKeyModalNotice(null);
        }}
        onConfigChanged={(nextConfig) => setByokConfig(nextConfig)}
        contextNoticeBn={apiKeyModalNotice}
      />
    </div>
  );
}
