import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  ArrowLeftRight,
  Lock,
  Unlock,
  Plus,
  Trash2,
  GripVertical,
  RotateCcw,
  FileText,
  X,
  Upload,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Check,
  AlertTriangle,
  Pencil,
  Layers,
  Save,
  Edit3,
  FileUp,
  Download,
  Maximize2,
} from 'lucide-react';
import {
  BlockHorizontalPosition,
  DocumentTypeConfig,
  FormatBlueprintStep,
  LetterPartType,
  TemplateSectionBlock,
} from '../types';
import {
  CATEGORY_LABELS,
  DEFAULT_OFFICE_HEADERS,
  DEFAULT_SIGNATURES,
  toBengaliDigits,
} from '../constants';
import { deepNormalizeNFC } from '../utils/unicodeUtils';
import { saveBlobFile } from '../utils/fileDownload';
import {
  compileBlueprintStepsToBlocks,
  getBlockContainerStyle,
  getCenteredTitleForLayout,
  getDefaultTemplateBlocks,
  getEffectiveBlueprintSteps,
  getEffectiveTemplateBlocks,
  getRenderableHeaderAddressLines,
  LAYOUT_STYLE_METADATA,
  LETTER_PART_CATALOG,
} from '../utils/templateLayoutUtils';
import {
  analyzeLetterFormatImageWithAI,
  generatePreviewFromBlueprintWithAI,
} from '../services/aiService';

export type TemplateCreationMethod = 'blueprint' | 'image' | 'alt_upload';

interface A4TemplateLayoutEditorProps {
  template: DocumentTypeConfig;
  initialMode?: 'inspect' | 'edit';
  initialMethod?: TemplateCreationMethod;
  isBuiltInTemplate: boolean;
  onSaveAndLockTemplate: (updatedTemplate: DocumentTypeConfig) => Promise<void>;
  onSaveBlueprintOnly?: (updatedTemplate: DocumentTypeConfig) => Promise<void>;
  onResetToDefault?: (templateId: string) => Promise<void>;
  onUseTemplate: (tpl: DocumentTypeConfig) => void;
  onClose: () => void;
}

type SimpleSizePreset = 'small' | 'medium' | 'large';

function getBlockSizePreset(block: TemplateSectionBlock): SimpleSizePreset {
  const font = block.fontSizePt ?? 11.5;
  const width = block.widthPercent ?? 100;
  if (font >= 13) return 'large';
  if (font <= 10.5 || width <= 60) return 'small';
  return 'medium';
}

function applySizePresetToBlock(
  block: TemplateSectionBlock,
  preset: SimpleSizePreset
): Partial<TemplateSectionBlock> {
  if (preset === 'small') {
    const isFullFlowType =
      block.type === 'main_body' ||
      block.type === 'distribution' ||
      block.type === 'memo_date';
    return {
      widthPercent: isFullFlowType ? 85 : 55,
      fontSizePt: 10,
      offsetX: undefined,
      offsetY: undefined,
    };
  }
  if (preset === 'large') {
    return {
      widthPercent: 100,
      fontSizePt: 13.5,
      offsetX: undefined,
      offsetY: undefined,
    };
  }
  return {
    widthPercent: 100,
    fontSizePt: 11.5,
    offsetX: undefined,
    offsetY: undefined,
  };
}

export const A4TemplateLayoutEditor: React.FC<A4TemplateLayoutEditorProps> = ({
  template,
  initialMode = 'edit',
  initialMethod = 'blueprint',
  isBuiltInTemplate,
  onSaveAndLockTemplate,
  onSaveBlueprintOnly,
  onResetToDefault,
  onUseTemplate,
  onClose,
}) => {
  const [workingTpl, setWorkingTpl] = useState<DocumentTypeConfig>(() => ({
    ...template,
  }));

  // Active Preview Creation Option: (a) Blueprint Rules, (b) Uploaded Picture + AI, or Alternative File Upload
  const [activeMethod, setActiveMethod] =
    useState<TemplateCreationMethod>(initialMethod);
  const [lastPreviewSource, setLastPreviewSource] =
    useState<TemplateCreationMethod>(template.finalizedMethod || initialMethod);
  const [lastPreviewSummaryBn, setLastPreviewSummaryBn] = useState<
    string | null
  >(template.finalizedSummaryBn || null);

  // Option (a): Step-by-Step Blueprint Rules state (Edit -> Save -> Generate Preview Letter)
  const [blueprintSteps, setBlueprintSteps] = useState<FormatBlueprintStep[]>(
    () =>
      getEffectiveBlueprintSteps(template).map((s, idx) => ({
        step: toBengaliDigits(idx + 1),
        title: s.title,
        detail: s.detail,
      }))
  );
  const [draftingRulesText, setDraftingRulesText] = useState<string>(
    template.draftingRules || ''
  );
  const [isEditingBlueprint, setIsEditingBlueprint] = useState<boolean>(false);
  const [isSavingBlueprint, setIsSavingBlueprint] = useState<boolean>(false);
  const [blueprintSavedMessage, setBlueprintSavedMessage] = useState<
    string | null
  >(null);
  const [isGeneratingFromBlueprint, setIsGeneratingFromBlueprint] =
    useState<boolean>(false);

  // Preview Blocks state (Moveable & Resizeable on A4 Page)
  const [blocks, setBlocks] = useState<TemplateSectionBlock[]>(() =>
    getEffectiveTemplateBlocks(template.blockLayout, template).map((b) => ({
      ...b,
      offsetX: undefined,
      offsetY: undefined,
      sampleFields: b.sampleFields ? { ...b.sampleFields } : undefined,
    }))
  );

  const [isLockedView, setIsLockedView] = useState<boolean>(
    initialMode === 'inspect'
      ? true
      : Boolean(template.isFormatLocked && initialMode !== 'edit')
  );
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [previewGeneratedNotice, setPreviewGeneratedNotice] = useState<
    string | null
  >(null);

  // Interactive mouse drag-resize state for A4 preview blocks
  const a4SheetRef = useRef<HTMLDivElement | null>(null);
  const [resizingState, setResizingState] = useState<{
    blockId: string;
    startX: number;
    startY: number;
    startWidthPercent: number;
    startMinHeightPx: number;
  } | null>(null);

  // Add Part form state
  const [showAddPartPanel, setShowAddPartPanel] = useState<boolean>(false);
  const [manualPartName, setManualPartName] = useState<string>('');
  const [manualPartContent, setManualPartContent] = useState<string>('');
  const [manualPartPosition, setManualPartPosition] =
    useState<BlockHorizontalPosition>('left');

  // Option (b): Upload Reference Image & Gemini Layout Analysis state
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const altFileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedImagePreview, setUploadedImagePreview] = useState<
    string | null
  >(null);
  const [uploadedImageMeta, setUploadedImageMeta] = useState<{
    base64: string;
    mimeType: string;
    fileName?: string;
  } | null>(null);
  const [showRefImageSideBySide, setShowRefImageSideBySide] =
    useState<boolean>(true);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState<boolean>(false);
  const [imageAnalysisStatus, setImageAnalysisStatus] = useState<string | null>(
    null
  );
  const [imageAnalysisError, setImageAnalysisError] = useState<string | null>(
    null
  );

  // Alternative Upload state
  const [altUploadStatus, setAltUploadStatus] = useState<string | null>(null);
  const [altUploadError, setAltUploadError] = useState<string | null>(null);

  const sampleHeader = useMemo(
    () => deepNormalizeNFC(DEFAULT_OFFICE_HEADERS[0]),
    []
  );
  const sampleSig = useMemo(() => deepNormalizeNFC(DEFAULT_SIGNATURES[0]), []);

  const normalizeBlocks = (
    list: TemplateSectionBlock[]
  ): TemplateSectionBlock[] =>
    deepNormalizeNFC(
      list.map((b, idx) => ({
        ...b,
        order: idx,
        offsetX: undefined,
        offsetY: undefined,
      }))
    );

  // --- OPTION (A): STEP-BY-STEP BLUEPRINT EDIT, SAVE & GENERATE PREVIEW ---
  const handleUpdateBlueprintStep = (
    index: number,
    field: 'title' | 'detail',
    value: string
  ) => {
    setBlueprintSteps((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      )
    );
  };

  const handleMoveBlueprintStep = (index: number, direction: -1 | 1) => {
    setBlueprintSteps((prev) => {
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
    setBlueprintSteps((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((s, idx) => ({ ...s, step: toBengaliDigits(idx + 1) }))
    );
  };

  const handleAddBlueprintStep = () => {
    setBlueprintSteps((prev) => [
      ...prev,
      {
        step: toBengaliDigits(prev.length + 1),
        title: '',
        detail: '',
      },
    ]);
  };

  const handleResetBlueprintToDefault = () => {
    const defaults = (
      LAYOUT_STYLE_METADATA[workingTpl.layoutStyle]?.structuralSteps || []
    ).map((s, idx) => ({
      step: toBengaliDigits(idx + 1),
      title: s.title,
      detail: s.detail,
    }));
    setBlueprintSteps(defaults);
  };

  const getCleanedBlueprintSteps = (): FormatBlueprintStep[] =>
    blueprintSteps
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

  const handleSaveBlueprintRules = async () => {
    const cleaned = getCleanedBlueprintSteps();
    if (cleaned.length === 0) {
      setBlueprintSavedMessage(
        'কমপক্ষে একটি ব্লুপ্রিন্ট ধাপ যুক্ত করে সংরক্ষণ করুন।'
      );
      return;
    }

    setIsSavingBlueprint(true);
    try {
      const updatedTpl: DocumentTypeConfig = {
        ...workingTpl,
        draftingRules: draftingRulesText.trim() || workingTpl.draftingRules,
        formatBlueprintSteps: cleaned,
      };
      setWorkingTpl(updatedTpl);
      setBlueprintSteps(cleaned);
      setIsEditingBlueprint(false);
      if (onSaveBlueprintOnly) {
        await onSaveBlueprintOnly(updatedTpl);
      } else {
        await onSaveAndLockTemplate(updatedTpl);
      }
      setBlueprintSavedMessage(
        `ধাপে ধাপে ব্লুপ্রিন্ট নিয়মাবলি (${toBengaliDigits(
          cleaned.length
        )}টি ধাপ) সংরক্ষিত হয়েছে। এখন নিচের বাটনে ক্লিক করে প্রিভিউ পত্র তৈরি করুন।`
      );
    } finally {
      setIsSavingBlueprint(false);
    }
  };

  const handleGeneratePreviewFromBlueprint = async (useAi = true) => {
    const cleaned = getCleanedBlueprintSteps();
    if (cleaned.length === 0) {
      setBlueprintSavedMessage(
        'প্রিভিউ পত্র তৈরির জন্য অন্তত একটি ব্লুপ্রিন্ট ধাপ প্রয়োজন।'
      );
      return;
    }

    setIsGeneratingFromBlueprint(true);
    setBlueprintSavedMessage(null);
    setPreviewGeneratedNotice(null);

    const updatedTplWithRules: DocumentTypeConfig = {
      ...workingTpl,
      draftingRules: draftingRulesText.trim() || workingTpl.draftingRules,
      formatBlueprintSteps: cleaned,
    };
    setWorkingTpl(updatedTplWithRules);

    if (!useAi) {
      const compiled = compileBlueprintStepsToBlocks(
        updatedTplWithRules,
        cleaned
      );
      const summary =
        'ব্লুপ্রিন্টের ধাপসমূহ অনুসরণ করে A4 প্রিভিউ পত্র তৈরি হয়েছে। এখন অংশগুলো সরাতে (Move) ও আকার পরিবর্তন (Resize) করতে পারেন।';
      setBlocks(normalizeBlocks(compiled));
      setIsLockedView(false);
      setLastPreviewSource('blueprint');
      setLastPreviewSummaryBn(summary);
      setIsGeneratingFromBlueprint(false);
      setPreviewGeneratedNotice(summary);
      return;
    }

    try {
      const aiRes = await generatePreviewFromBlueprintWithAI({
        templateNameBn: updatedTplWithRules.nameBn,
        layoutStyle: updatedTplWithRules.layoutStyle,
        draftingRules: updatedTplWithRules.draftingRules,
        blueprintSteps: cleaned,
      });

      if (aiRes.blocks && aiRes.blocks.length > 0) {
        const summary =
          aiRes.detectedLayoutSummaryBn ||
          'ব্লুপ্রিন্ট নিয়মাবলি অনুসরণ করে এআই প্রিভিউ পত্র তৈরি করেছে। এখন যেকোনো অংশ সরাতে ও রিসাইজ করতে পারেন।';
        setBlocks(normalizeBlocks(aiRes.blocks));
        setIsLockedView(false);
        setLastPreviewSource('blueprint');
        setLastPreviewSummaryBn(summary);
        setPreviewGeneratedNotice(summary);
      } else {
        const compiled = compileBlueprintStepsToBlocks(
          updatedTplWithRules,
          cleaned
        );
        const summary =
          'ব্লুপ্রিন্টের ধাপসমূহ অনুসরণ করে প্রিভিউ পত্র তৈরি হয়েছে। এখন অংশগুলো সরাতে ও আকার পরিবর্তন করতে পারেন।';
        setBlocks(normalizeBlocks(compiled));
        setIsLockedView(false);
        setLastPreviewSource('blueprint');
        setLastPreviewSummaryBn(summary);
        setPreviewGeneratedNotice(summary);
      }
    } catch {
      // Fallback deterministically so blueprint preview generation always succeeds
      const compiled = compileBlueprintStepsToBlocks(
        updatedTplWithRules,
        cleaned
      );
      const summary =
        'ব্লুপ্রিন্টের ধাপসমূহ অনুসরণ করে প্রিভিউ পত্র তৈরি হয়েছে। এখন অংশগুলো সরাতে (Move) ও আকার পরিবর্তন (Resize) করতে পারেন।';
      setBlocks(normalizeBlocks(compiled));
      setIsLockedView(false);
      setLastPreviewSource('blueprint');
      setLastPreviewSummaryBn(summary);
      setPreviewGeneratedNotice(summary);
    } finally {
      setIsGeneratingFromBlueprint(false);
    }
  };

  // --- OPTION (B): UPLOAD PICTURE & USE AI TO GENERATE PREVIEW LETTER ---
  const runImageLayoutAnalysis = async (base64: string, mimeType: string) => {
    setIsAnalyzingImage(true);
    setImageAnalysisError(null);
    setPreviewGeneratedNotice(null);
    setImageAnalysisStatus(
      'আপলোড করা ছবির পত্রের কাঠামো, অংশগুলোর অবস্থান ও আকার এআই দিয়ে বিশ্লেষণ করা হচ্ছে...'
    );

    try {
      const result = await analyzeLetterFormatImageWithAI(
        base64,
        mimeType,
        workingTpl.nameBn,
        (_attempt, _max, msg) => setImageAnalysisStatus(msg)
      );

      if (result.blocks && result.blocks.length > 0) {
        setBlocks(normalizeBlocks(result.blocks));
        setIsLockedView(false);
        const summary =
          result.detectedLayoutSummaryBn ||
          'আপলোডকৃত ছবি অনুসরণ করে এআই প্রিভিউ পত্র তৈরি করেছে। এখন অংশগুলো সরাতে ও রিসাইজ করতে পারেন।';
        setLastPreviewSource('image');
        setLastPreviewSummaryBn(summary);
        setImageAnalysisStatus(summary);
        setPreviewGeneratedNotice(summary);
      }
    } catch (err: any) {
      setImageAnalysisError(
        err?.message ||
          'ছবিটি বিশ্লেষণ করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
      );
      setImageAnalysisStatus(null);
    } finally {
      setIsAnalyzingImage(false);
    }
  };

  const handleImageFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    autoGenerate = true
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageAnalysisError(
        'অনুগ্রহ করে একটি বৈধ ছবির ফাইল (JPG, PNG, WebP) নির্বাচন করুন।'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setUploadedImagePreview(dataUrl);
      const base64Part = dataUrl.includes(',')
        ? dataUrl.split(',')[1]
        : dataUrl;
      const mimeType = file.type || 'image/jpeg';
      setUploadedImageMeta({
        base64: base64Part,
        mimeType,
        fileName: file.name,
      });
      setShowRefImageSideBySide(true);
      setImageAnalysisError(null);
      if (autoGenerate) {
        void runImageLayoutAnalysis(base64Part, mimeType);
      } else {
        setImageAnalysisStatus(
          `"${file.name}" আপলোড হয়েছে। এখন "এআই দিয়ে প্রিভিউ পত্র তৈরি করুন" বাটনে ক্লিক করুন।`
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // --- ALTERNATIVE UPLOAD OPTION (Blueprint Rules TXT/MD, Saved Format JSON, or Letter Image) ---
  const handleAlternativeFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAltUploadError(null);
    setAltUploadStatus(null);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        setUploadedImagePreview(dataUrl);
        const base64Part = dataUrl.includes(',')
          ? dataUrl.split(',')[1]
          : dataUrl;
        const mimeType = file.type || 'image/jpeg';
        setUploadedImageMeta({
          base64: base64Part,
          mimeType,
          fileName: file.name,
        });
        setShowRefImageSideBySide(true);
        setAltUploadStatus(
          `ছবির ফাইল "${file.name}" আপলোড হয়েছে এবং এআই দিয়ে প্রিভিউ পত্র তৈরি করা হচ্ছে...`
        );
        void runImageLayoutAnalysis(base64Part, mimeType);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawText = String(reader.result || '').trim();
      if (!rawText) {
        setAltUploadError('আপলোড করা ফাইলটি খালি।');
        return;
      }

      // Check if JSON template or block layout
      if (file.name.endsWith('.json') || rawText.startsWith('{') || rawText.startsWith('[')) {
        try {
          const parsed = JSON.parse(rawText);
          if (Array.isArray(parsed)) {
            const summary = `আপলোডকৃত ফরম্যাট ফাইল ("${file.name}") থেকে প্রিভিউ পত্র তৈরি হয়েছে।`;
            setBlocks(normalizeBlocks(parsed));
            setIsLockedView(false);
            setLastPreviewSource('alt_upload');
            setLastPreviewSummaryBn(summary);
            setAltUploadStatus(
              `"${file.name}" থেকে পত্রের ফরম্যাট ব্লকসমূহ সফলভাবে প্রিভিউ পত্রে লোড হয়েছে।`
            );
            setPreviewGeneratedNotice(summary);
            return;
          }
          if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed.formatBlueprintSteps)) {
              setBlueprintSteps(
                parsed.formatBlueprintSteps.map((s: any, idx: number) => ({
                  step: toBengaliDigits(idx + 1),
                  title: String(s.title || `ধাপ ${toBengaliDigits(idx + 1)}`),
                  detail: String(s.detail || ''),
                }))
              );
            }
            if (typeof parsed.draftingRules === 'string') {
              setDraftingRulesText(parsed.draftingRules);
            }
            if (Array.isArray(parsed.blockLayout) && parsed.blockLayout.length > 0) {
              setBlocks(normalizeBlocks(parsed.blockLayout));
            } else if (Array.isArray(parsed.formatBlueprintSteps)) {
              const compiled = compileBlueprintStepsToBlocks(
                workingTpl,
                parsed.formatBlueprintSteps
              );
              setBlocks(normalizeBlocks(compiled));
            }
            const summary = `আপলোডকৃত ফরম্যাট ফাইল ("${file.name}") থেকে প্রিভিউ পত্র তৈরি হয়েছে।`;
            setIsLockedView(false);
            setLastPreviewSource('alt_upload');
            setLastPreviewSummaryBn(summary);
            setAltUploadStatus(
              `"${file.name}" ফরম্যাট ফাইল থেকে ব্লুপ্রিন্ট ও প্রিভিউ পত্র সফলভাবে লোড হয়েছে।`
            );
            setPreviewGeneratedNotice(summary);
            return;
          }
        } catch {
          // Fall through to text line parser
        }
      }

      // Parse text/markdown lines as step-by-step blueprint rules and compile preview
      const lines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const parsedSteps: FormatBlueprintStep[] = lines.map((line, idx) => {
        const cleanedLine = line.replace(/^[০-৯0-9]+[.|)\-:]\s*/, '');
        const colonIdx = cleanedLine.indexOf(':');
        const dashIdx = cleanedLine.indexOf('—');
        const splitAt =
          colonIdx > 0 && colonIdx < 45
            ? colonIdx
            : dashIdx > 0 && dashIdx < 45
            ? dashIdx
            : -1;

        if (splitAt !== -1) {
          return {
            step: toBengaliDigits(idx + 1),
            title: cleanedLine.slice(0, splitAt).trim(),
            detail: cleanedLine.slice(splitAt + 1).trim(),
          };
        }
        return {
          step: toBengaliDigits(idx + 1),
          title: cleanedLine.slice(0, 36).trim(),
          detail: cleanedLine,
        };
      });

      if (parsedSteps.length > 0) {
        setBlueprintSteps(parsedSteps);
        const compiled = compileBlueprintStepsToBlocks(workingTpl, parsedSteps);
        const summary = `আপলোডকৃত "${file.name}" ফাইলের নিয়ম অনুযায়ী প্রিভিউ পত্র তৈরি হয়েছে।`;
        setBlocks(normalizeBlocks(compiled));
        setIsLockedView(false);
        setLastPreviewSource('alt_upload');
        setLastPreviewSummaryBn(summary);
        setAltUploadStatus(
          `"${file.name}" থেকে ${toBengaliDigits(
            parsedSteps.length
          )}টি ব্লুপ্রিন্ট ধাপ ও প্রিভিউ পত্র তৈরি করা হয়েছে।`
        );
        setPreviewGeneratedNotice(summary);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadFormatJson = async () => {
    const exportPayload = {
      id: workingTpl.id,
      nameBn: workingTpl.nameBn,
      nameEn: workingTpl.nameEn,
      layoutStyle: workingTpl.layoutStyle,
      draftingRules: draftingRulesText.trim() || workingTpl.draftingRules,
      formatBlueprintSteps: getCleanedBlueprintSteps(),
      blockLayout: normalizeBlocks(blocks),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    await saveBlobFile(
      blob,
      `${workingTpl.nameBn.replace(/\s+/g, '_')}_format.json`,
      'application/json'
    );
  };

  // --- MOVEABLE & RESIZEABLE HANDLERS FOR A4 PREVIEW BLOCKS ---
  const handleStartResize = (
    e: React.MouseEvent,
    block: TemplateSectionBlock
  ) => {
    if (isLockedView) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidthPercent = block.widthPercent ?? 100;
    const startMinHeightPx = block.minHeightPx ?? 48;
    const sheetWidth = a4SheetRef.current?.clientWidth || 720;

    setResizingState({
      blockId: block.id,
      startX,
      startY,
      startWidthPercent,
      startMinHeightPx,
    });

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      const deltaPct = Math.round((deltaX / sheetWidth) * 100);
      const nextWidth = Math.max(
        35,
        Math.min(100, startWidthPercent + deltaPct)
      );
      const nextHeight = Math.max(32, Math.min(420, startMinHeightPx + deltaY));

      setBlocks((prev) =>
        prev.map((b) =>
          b.id === block.id
            ? {
                ...b,
                widthPercent: nextWidth,
                minHeightPx: nextHeight > 44 ? nextHeight : undefined,
              }
            : b
        )
      );
    };

    const onMouseUp = () => {
      setResizingState(null);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleMoveBlock = (blockId: string, direction: 'up' | 'down') => {
    if (isLockedView) return;
    const enabledList = blocks.filter((b) => b.enabled);
    const currentPos = enabledList.findIndex((b) => b.id === blockId);
    const targetPos = direction === 'up' ? currentPos - 1 : currentPos + 1;
    if (currentPos === -1 || targetPos < 0 || targetPos >= enabledList.length) {
      return;
    }

    const idA = enabledList[currentPos].id;
    const idB = enabledList[targetPos].id;
    const next = [...blocks];
    const idxA = next.findIndex((b) => b.id === idA);
    const idxB = next.findIndex((b) => b.id === idB);
    if (idxA === -1 || idxB === -1) return;

    const temp = next[idxA];
    next[idxA] = next[idxB];
    next[idxB] = temp;
    setBlocks(normalizeBlocks(next));
  };

  const handleDropBlock = (targetId: string) => {
    if (isLockedView || !draggedBlockId || draggedBlockId === targetId) {
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      return;
    }
    const fromIdx = blocks.findIndex((b) => b.id === draggedBlockId);
    const toIdx = blocks.findIndex((b) => b.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const updated = [...blocks];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    setBlocks(normalizeBlocks(updated));
    setDraggedBlockId(null);
    setDragOverBlockId(null);
  };

  const updateBlock = (id: string, patch: Partial<TemplateSectionBlock>) => {
    if (isLockedView) return;
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  const updateBlockSampleField = (
    id: string,
    fieldKey: string,
    value: string
  ) => {
    if (isLockedView) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              sampleFields: {
                ...(b.sampleFields || {}),
                [fieldKey]: value,
              },
            }
          : b
      )
    );
  };

  const handleRemoveBlock = (id: string) => {
    if (isLockedView) return;
    setBlocks((prev) =>
      normalizeBlocks(
        prev.map((b) => (b.id === id ? { ...b, enabled: false } : b))
      )
    );
  };

  const handleAddStandardPart = (type: LetterPartType) => {
    if (isLockedView) return;
    const existingDisabled = blocks.find((b) => b.type === type && !b.enabled);
    if (existingDisabled) {
      setBlocks((prev) =>
        normalizeBlocks(
          prev.map((b) =>
            b.id === existingDisabled.id ? { ...b, enabled: true } : b
          )
        )
      );
      return;
    }

    const catalogItem = LETTER_PART_CATALOG.find((c) => c.type === type);
    const newBlock: TemplateSectionBlock = {
      id: `blk_${type}_${Date.now()}`,
      type,
      labelBn: catalogItem?.labelBn.split('(')[0].trim() || 'পত্রের অংশ',
      enabled: true,
      order: blocks.length,
      position: catalogItem?.defaultPosition || 'left',
      widthPercent: 100,
      fontSizePt: type === 'document_title' ? 13.5 : 11.5,
      customHeading:
        type === 'document_title'
          ? getCenteredTitleForLayout(workingTpl.layoutStyle, workingTpl.nameBn)
          : type === 'recipient'
          ? 'প্রাপক:'
          : type === 'subject'
          ? 'বিষয়:'
          : type === 'reference'
          ? 'সূত্র:'
          : type === 'attachments'
          ? 'সংযুক্তি:'
          : type === 'distribution'
          ? workingTpl.defaultDistributionHeading ||
            'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো:'
          : undefined,
      sampleContent:
        type === 'salutation'
          ? workingTpl.defaultSalutation || 'মহোদয়,'
          : type === 'signature'
          ? workingTpl.defaultClosing || 'আপনার অনুগত,'
          : undefined,
    };

    setBlocks((prev) => normalizeBlocks([...prev, newBlock]));
  };

  const handleAddManualPart = () => {
    if (isLockedView) return;
    if (!manualPartName.trim() && !manualPartContent.trim()) return;
    const cleanName = manualPartName.trim() || 'নতুন অংশ';
    const newBlock: TemplateSectionBlock = {
      id: `blk_custom_${Date.now()}`,
      type: 'custom_block',
      labelBn: cleanName,
      enabled: true,
      order: blocks.length,
      position: manualPartPosition,
      widthPercent: 100,
      fontSizePt: 11.5,
      customHeading: cleanName,
      sampleContent: manualPartContent.trim(),
    };
    setBlocks((prev) => normalizeBlocks([...prev, newBlock]));
    setManualPartName('');
    setManualPartContent('');
    setManualPartPosition('left');
    setShowAddPartPanel(false);
  };

  // --- FINALIZE & SAVE THE FINAL FORMAT (ALL NEXT LETTERS STRICTLY FOLLOW) ---
  const buildFinalizedTemplateObject = (): DocumentTypeConfig => {
    const normalized = normalizeBlocks(blocks);
    const cleanedSteps = getCleanedBlueprintSteps();

    const subjectBlk = normalized.find(
      (b) => b.type === 'subject' && b.enabled
    );
    const bodyBlk = normalized.find((b) => b.type === 'main_body' && b.enabled);
    const salBlk = normalized.find((b) => b.type === 'salutation' && b.enabled);
    const sigBlk = normalized.find((b) => b.type === 'signature' && b.enabled);
    const distBlk = normalized.find(
      (b) => b.type === 'distribution' && b.enabled
    );
    const recBlk = normalized.find((b) => b.type === 'recipient' && b.enabled);
    const refBlk = normalized.find((b) => b.type === 'reference' && b.enabled);

    const resolvedMethod: TemplateCreationMethod =
      lastPreviewSource || activeMethod;
    const defaultSummaryBn =
      resolvedMethod === 'image'
        ? 'আপলোডকৃত ছবি থেকে এআই-এর মাধ্যমে ফরম্যাট তৈরি ও চূড়ান্ত করা হয়েছে।'
        : resolvedMethod === 'alt_upload'
        ? 'আপলোডকৃত ফরম্যাট ফাইল থেকে কাঠামো চূড়ান্ত করা হয়েছে।'
        : 'ধাপে ধাপে ব্লুপ্রিন্ট নিয়ম অনুসরণ করে ফরম্যাট চূড়ান্ত করা হয়েছে।';

    return {
      ...workingTpl,
      nameBn: workingTpl.nameBn.trim() || template.nameBn,
      categoryNameBn:
        CATEGORY_LABELS[workingTpl.category]?.nameBn ||
        workingTpl.categoryNameBn,
      draftingRules: draftingRulesText.trim() || workingTpl.draftingRules,
      formatBlueprintSteps:
        cleanedSteps.length > 0
          ? cleanedSteps
          : workingTpl.formatBlueprintSteps,
      requiresRecipient: Boolean(recBlk),
      requiresSubject: Boolean(subjectBlk),
      requiresReference: Boolean(refBlk),
      requiresSalutation: Boolean(salBlk),
      defaultSalutation:
        salBlk?.sampleContent !== undefined
          ? salBlk.sampleContent
          : workingTpl.defaultSalutation,
      defaultClosing:
        sigBlk?.sampleContent !== undefined
          ? sigBlk.sampleContent
          : workingTpl.defaultClosing,
      defaultDistributionHeading:
        distBlk?.customHeading !== undefined
          ? distBlk.customHeading
          : workingTpl.defaultDistributionHeading,
      sampleSubject:
        subjectBlk?.sampleContent !== undefined
          ? subjectBlk.sampleContent
          : workingTpl.sampleSubject,
      sampleBodyPrompt:
        bodyBlk?.sampleContent !== undefined
          ? bodyBlk.sampleContent
          : workingTpl.sampleBodyPrompt,
      blockLayout: normalized,
      isFormatLocked: true,
      finalizedMethod: resolvedMethod,
      finalizedSummaryBn: lastPreviewSummaryBn || defaultSummaryBn,
      finalizedReferenceImageName:
        resolvedMethod === 'image'
          ? uploadedImageMeta?.fileName || workingTpl.finalizedReferenceImageName
          : undefined,
      finalizedAt: new Date().toISOString(),
    };
  };

  const handleSaveAndLock = async () => {
    setIsSaving(true);
    try {
      const finalTemplate = buildFinalizedTemplateObject();
      await onSaveAndLockTemplate(finalTemplate);
      setWorkingTpl(finalTemplate);
      setBlocks(finalTemplate.blockLayout || []);
      setIsLockedView(true);
      setPreviewGeneratedNotice(
        `"${finalTemplate.nameBn}"-এর চূড়ান্ত ফরম্যাট লক ও সংরক্ষিত হয়েছে। এখন থেকে এই টেমপ্লেটে যত পত্র তৈরি ও প্রকাশ করবেন, সব পত্র কঠোরভাবে এই ফরম্যাট অনুসরণ করবে।`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const enabledBlocks = blocks.filter((b) => b.enabled);
  const missingStandardParts = LETTER_PART_CATALOG.filter(
    (cat) =>
      cat.type !== 'custom_block' &&
      !enabledBlocks.some((b) => b.type === cat.type)
  );

  // Renders the simple example letter part content (every text line editable when unlocked)
  const renderExamplePartContent = (rawBlock: TemplateSectionBlock) => {
    const block = deepNormalizeNFC(rawBlock);
    const isNarrow =
      block.widthPercent !== undefined && block.widthPercent < 90;
    const sf = block.sampleFields || {};
    const editInputCls =
      'border-b border-dashed border-emerald-600/60 bg-transparent focus:outline-none focus:border-emerald-700';

    switch (block.type) {
      case 'header': {
        const countryNameVal = sf.countryName ?? sampleHeader.countryName;
        const ministryVal = sf.ministry ?? sampleHeader.ministry;
        const directorateVal = sf.directorate ?? sampleHeader.directorate;
        const officeNameVal = sf.officeName ?? sampleHeader.officeName;
        const officeAddressVal =
          sf.officeAddress ??
          getRenderableHeaderAddressLines(sampleHeader.officeAddress).join('\n');
        const splitSigNameVal = sf.splitSigName ?? sampleSig.name;
        const splitSigDesignationVal =
          sf.splitSigDesignation ?? sampleSig.designation;
        const splitSigPhoneLineVal =
          sf.splitSigPhoneLine ?? `ফোন: ${sampleSig.phone}`;
        const splitSigEmailLineVal =
          sf.splitSigEmailLine ?? `ইমেইল: ${sampleSig.email}`;

        if (block.position === 'split') {
          const leftCol = (
            <div className="text-left space-y-0.5 flex-1 min-w-[180px]">
              {!isLockedView ? (
                <>
                  <input
                    type="text"
                    value={countryNameVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'countryName', e.target.value)
                    }
                    placeholder="রাষ্ট্রের নাম"
                    className={`font-bold w-full text-left ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={ministryVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'ministry', e.target.value)
                    }
                    placeholder="মন্ত্রণালয় / বিভাগ"
                    className={`w-full text-left ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={officeNameVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'officeName', e.target.value)
                    }
                    placeholder="কার্যালয়ের নাম"
                    className={`font-semibold w-full text-left ${editInputCls}`}
                  />
                  <textarea
                    rows={2}
                    value={officeAddressVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'officeAddress', e.target.value)
                    }
                    placeholder="কার্যালয়ের ঠিকানা ও ওয়েবসাইট"
                    className="w-full p-1 text-left border border-dashed border-emerald-600/60 rounded bg-transparent focus:outline-none leading-snug"
                  />
                </>
              ) : (
                <>
                  {countryNameVal && <p className="font-bold">{countryNameVal}</p>}
                  {ministryVal && <p>{ministryVal}</p>}
                  {officeNameVal && <p className="font-semibold">{officeNameVal}</p>}
                  {officeAddressVal
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                </>
              )}
            </div>
          );
          const rightCol = (
            <div className="text-right space-y-0.5 flex-1 min-w-[180px]">
              {!isLockedView ? (
                <>
                  <input
                    type="text"
                    value={splitSigNameVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'splitSigName', e.target.value)
                    }
                    placeholder="কর্মকর্তার নাম"
                    className={`font-bold w-full text-right ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={splitSigDesignationVal}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'splitSigDesignation',
                        e.target.value
                      )
                    }
                    placeholder="পদবি"
                    className={`w-full text-right ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={splitSigPhoneLineVal}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'splitSigPhoneLine',
                        e.target.value
                      )
                    }
                    placeholder="ফোন: ..."
                    className={`w-full text-right text-[0.9em] ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={splitSigEmailLineVal}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'splitSigEmailLine',
                        e.target.value
                      )
                    }
                    placeholder="ইমেইল: ..."
                    className={`w-full text-right text-[0.9em] ${editInputCls}`}
                  />
                </>
              ) : (
                <>
                  {splitSigNameVal && <p className="font-bold">{splitSigNameVal}</p>}
                  {splitSigDesignationVal && <p>{splitSigDesignationVal}</p>}
                  {splitSigPhoneLineVal && (
                    <p className="text-[0.9em]">{splitSigPhoneLineVal}</p>
                  )}
                  {splitSigEmailLineVal && (
                    <p className="text-[0.9em]">{splitSigEmailLineVal}</p>
                  )}
                </>
              )}
            </div>
          );
          return (
            <div className="flex justify-between items-start gap-3 pb-2 border-b border-slate-300">
              {block.swapSplitSides ? (
                <>
                  {rightCol}
                  {leftCol}
                </>
              ) : (
                <>
                  {leftCol}
                  {rightCol}
                </>
              )}
            </div>
          );
        }

        const alignClass =
          block.position === 'left'
            ? 'text-left'
            : block.position === 'right'
            ? 'text-right'
            : 'text-center';
        return (
          <div className={`${alignClass} leading-snug space-y-0.5`}>
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={countryNameVal}
                  onChange={(e) =>
                    updateBlockSampleField(block.id, 'countryName', e.target.value)
                  }
                  placeholder="গণপ্রজাতন্ত্রী বাংলাদেশ সরকার"
                  className={`font-bold text-[1.12em] w-full ${alignClass} ${editInputCls}`}
                />
                <input
                  type="text"
                  value={ministryVal}
                  onChange={(e) =>
                    updateBlockSampleField(block.id, 'ministry', e.target.value)
                  }
                  placeholder="মন্ত্রণালয় / বিভাগ"
                  className={`w-full ${alignClass} ${editInputCls}`}
                />
                <input
                  type="text"
                  value={directorateVal}
                  onChange={(e) =>
                    updateBlockSampleField(block.id, 'directorate', e.target.value)
                  }
                  placeholder="অধিদপ্তর / পরিদপ্তর"
                  className={`w-full ${alignClass} ${editInputCls}`}
                />
                <input
                  type="text"
                  value={officeNameVal}
                  onChange={(e) =>
                    updateBlockSampleField(block.id, 'officeName', e.target.value)
                  }
                  placeholder="কার্যালয়ের নাম"
                  className={`font-semibold w-full ${alignClass} ${editInputCls}`}
                />
                <textarea
                  rows={2}
                  value={officeAddressVal}
                  onChange={(e) =>
                    updateBlockSampleField(block.id, 'officeAddress', e.target.value)
                  }
                  placeholder="ঠিকানা, ওয়েবসাইট ও যোগাযোগ"
                  className={`w-full p-1 border border-dashed border-emerald-600/60 rounded bg-transparent focus:outline-none leading-snug ${alignClass}`}
                />
              </>
            ) : (
              <>
                {countryNameVal && (
                  <p className="font-bold text-[1.12em]">{countryNameVal}</p>
                )}
                {ministryVal && <p>{ministryVal}</p>}
                {directorateVal && <p>{directorateVal}</p>}
                {officeNameVal && <p className="font-semibold">{officeNameVal}</p>}
                {officeAddressVal
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
              </>
            )}
          </div>
        );
      }

      case 'memo_date': {
        const memoPrefixLabel =
          block.customHeading !== undefined
            ? block.customHeading
            : workingTpl.layoutStyle === 'do_letter'
            ? 'আধা-সরকারি পত্র নং: '
            : 'স্মারক নং: ';
        const memoNumberText =
          sf.memoNumberText ?? `${sampleHeader.memoPrefix}.২৬-১০৮`;
        const dateLabelText = sf.dateLabel ?? 'তারিখ:';
        const dateBnText = sf.dateBn ?? '১২ অগ্রহায়ণ ১৪৩৩ বঙ্গাব্দ';
        const dateEnText = sf.dateEn ?? '২৭ নভেম্বর ২০২৬ খ্রিষ্টাব্দ';

        const memoNode = (
          <div>
            {!isLockedView ? (
              <span className="inline-flex items-center gap-1 flex-wrap">
                <input
                  type="text"
                  value={memoPrefixLabel}
                  onChange={(e) =>
                    updateBlock(block.id, { customHeading: e.target.value })
                  }
                  placeholder="স্মারক নং:"
                  className={`w-28 font-semibold ${editInputCls}`}
                />
                <input
                  type="text"
                  value={memoNumberText}
                  onChange={(e) =>
                    updateBlockSampleField(block.id, 'memoNumberText', e.target.value)
                  }
                  placeholder="৪৫.০১..."
                  className={`w-48 ${editInputCls}`}
                />
              </span>
            ) : (
              <span>
                {memoPrefixLabel}
                {memoNumberText}
              </span>
            )}
          </div>
        );

        const dateNode = (
          <div className="inline-flex items-center">
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={dateLabelText}
                  onChange={(e) =>
                    updateBlockSampleField(block.id, 'dateLabel', e.target.value)
                  }
                  placeholder="তারিখ:"
                  className={`w-14 mr-1.5 ${editInputCls}`}
                />
                <div className="text-center space-y-0.5">
                  <div className="border-b border-black pb-0.5">
                    <input
                      type="text"
                      value={dateBnText}
                      onChange={(e) =>
                        updateBlockSampleField(block.id, 'dateBn', e.target.value)
                      }
                      placeholder="বঙ্গাব্দ তারিখ"
                      className={`w-44 text-center ${editInputCls}`}
                    />
                  </div>
                  <div className="pt-0.5">
                    <input
                      type="text"
                      value={dateEnText}
                      onChange={(e) =>
                        updateBlockSampleField(block.id, 'dateEn', e.target.value)
                      }
                      placeholder="খ্রিষ্টাব্দ তারিখ"
                      className={`w-44 text-center ${editInputCls}`}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                {dateLabelText && <span className="mr-2">{dateLabelText}</span>}
                <div className="text-center">
                  {dateBnText && (
                    <div className="border-b border-black pb-0.5">{dateBnText}</div>
                  )}
                  {dateEnText && <div className="pt-0.5">{dateEnText}</div>}
                </div>
              </>
            )}
          </div>
        );

        if (block.position === 'split') {
          return (
            <div className="flex justify-between items-start gap-4 flex-wrap">
              {block.swapSplitSides ? (
                <>
                  <div className="text-left">{dateNode}</div>
                  <div className="text-right">{memoNode}</div>
                </>
              ) : (
                <>
                  <div className="text-left">{memoNode}</div>
                  <div className="text-right">{dateNode}</div>
                </>
              )}
            </div>
          );
        }

        const alignClass =
          block.position === 'center'
            ? 'text-center items-center'
            : block.position === 'right'
            ? 'text-right items-end'
            : 'text-left items-start';
        return (
          <div className={`flex flex-col space-y-1 ${alignClass}`}>
            {memoNode}
            {dateNode}
          </div>
        );
      }

      case 'document_title': {
        const headingVal =
          block.customHeading !== undefined
            ? block.customHeading
            : getCenteredTitleForLayout(
                workingTpl.layoutStyle,
                workingTpl.nameBn
              );
        const alignClass =
          block.position === 'left'
            ? 'text-left'
            : block.position === 'right'
            ? 'text-right'
            : 'text-center';
        return (
          <div className={`py-1 ${alignClass}`}>
            {!isLockedView ? (
              <input
                type="text"
                value={headingVal}
                onChange={(e) =>
                  updateBlock(block.id, { customHeading: e.target.value })
                }
                placeholder="শিরোনাম লিখুন..."
                className={`font-bold text-[1.15em] underline underline-offset-4 w-full ${alignClass} ${editInputCls}`}
              />
            ) : (
              headingVal && (
                <h2 className="font-bold text-[1.15em] underline underline-offset-4">
                  {headingVal}
                </h2>
              )
            )}
          </div>
        );
      }

      case 'recipient': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        const headingVal =
          block.customHeading !== undefined ? block.customHeading : 'বরাবর,';
        const recipientBody =
          block.sampleContent !== undefined
            ? block.sampleContent
            : 'সিভিল সার্জন\nসিভিল সার্জনের কার্যালয়, শরীয়তপুর।';
        return (
          <div className={`${alignClass} leading-snug space-y-1`}>
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={headingVal}
                  onChange={(e) =>
                    updateBlock(block.id, { customHeading: e.target.value })
                  }
                  placeholder="বরাবর / প্রাপক:"
                  className={`font-semibold w-full ${alignClass} ${editInputCls}`}
                />
                <textarea
                  rows={2}
                  value={recipientBody}
                  onChange={(e) =>
                    updateBlock(block.id, { sampleContent: e.target.value })
                  }
                  placeholder="প্রাপকের নাম, পদবি ও কার্যালয়ের ঠিকানা..."
                  className={`w-full p-1 border border-dashed border-emerald-600/60 rounded bg-transparent focus:outline-none leading-snug ${alignClass}`}
                />
              </>
            ) : (
              <>
                {headingVal && <p className="font-semibold mb-1">{headingVal}</p>}
                {recipientBody
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
              </>
            )}
          </div>
        );
      }

      case 'subject': {
        const justifyClass =
          block.position === 'center'
            ? 'justify-center text-center'
            : block.position === 'right'
            ? 'justify-end text-right'
            : 'justify-start text-left';
        const subjectLabel =
          block.customHeading !== undefined ? block.customHeading : 'বিষয়:';
        const subText =
          block.sampleContent !== undefined
            ? block.sampleContent
            : workingTpl.sampleSubject || `${workingTpl.nameBn} সংক্রান্ত।`;
        return (
          <div className={`flex items-baseline gap-1.5 ${justifyClass}`}>
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={subjectLabel}
                  onChange={(e) =>
                    updateBlock(block.id, { customHeading: e.target.value })
                  }
                  placeholder="বিষয়:"
                  className={`font-bold w-16 shrink-0 ${editInputCls}`}
                />
                <input
                  type="text"
                  value={subText}
                  onChange={(e) => {
                    updateBlock(block.id, { sampleContent: e.target.value });
                    setWorkingTpl((prev) => ({
                      ...prev,
                      sampleSubject: e.target.value,
                    }));
                  }}
                  placeholder="বিষয়বস্তু লিখুন..."
                  className={`font-bold w-full ${editInputCls}`}
                />
              </>
            ) : (
              <>
                {subjectLabel && (
                  <span className="font-bold shrink-0">{subjectLabel}</span>
                )}
                <span className="font-bold">{subText}</span>
              </>
            )}
          </div>
        );
      }

      case 'reference': {
        const justifyClass =
          block.position === 'center'
            ? 'justify-center text-center'
            : block.position === 'right'
            ? 'justify-end text-right'
            : 'justify-start text-left';
        const refLabel =
          block.customHeading !== undefined ? block.customHeading : 'সূত্র:';
        const refSample =
          block.sampleContent !== undefined
            ? block.sampleContent
            : 'স্মারক নং- ৪৫.০১.৮৬০০.০০০.০১.০০১.২৬-০৫৪; তারিখ: ১০ নভেম্বর ২০২৬ খ্রি.';
        return (
          <div className={`flex items-baseline gap-1.5 ${justifyClass}`}>
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={refLabel}
                  onChange={(e) =>
                    updateBlock(block.id, { customHeading: e.target.value })
                  }
                  placeholder="সূত্র:"
                  className={`font-bold w-16 shrink-0 ${editInputCls}`}
                />
                <input
                  type="text"
                  value={refSample}
                  onChange={(e) =>
                    updateBlock(block.id, { sampleContent: e.target.value })
                  }
                  placeholder="সূত্রের স্মারক ও তারিখ লিখুন..."
                  className={`w-full ${editInputCls}`}
                />
              </>
            ) : (
              <>
                {refLabel && (
                  <span className="font-bold shrink-0">{refLabel}</span>
                )}
                <span>{refSample}</span>
              </>
            )}
          </div>
        );
      }

      case 'salutation': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        const salVal =
          block.sampleContent !== undefined
            ? block.sampleContent
            : workingTpl.defaultSalutation || 'মহোদয়,';
        return (
          <div className={alignClass}>
            {!isLockedView ? (
              <input
                type="text"
                value={salVal}
                onChange={(e) => {
                  updateBlock(block.id, { sampleContent: e.target.value });
                  setWorkingTpl((prev) => ({
                    ...prev,
                    defaultSalutation: e.target.value,
                  }));
                }}
                placeholder="মহোদয়,"
                className={`${alignClass} ${editInputCls}`}
              />
            ) : (
              salVal && <p>{salVal}</p>
            )}
          </div>
        );
      }

      case 'main_body': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : block.position === 'left'
            ? 'text-left'
            : 'text-justify';
        const bodyVal =
          block.sampleContent !== undefined
            ? block.sampleContent
            : workingTpl.sampleBodyPrompt ||
              'উপর্যুক্ত বিষয়ের পরিপ্রেক্ষিতে জানানো যাচ্ছে যে, অত্র কার্যালয়ের দাপ্তরিক কার্যক্রম সুষ্ঠুভাবে পরিচালনার লক্ষ্যে প্রয়োজনীয় ব্যবস্থা গ্রহণের জন্য অনুরোধ করা হলো।';
        return (
          <div className={alignClass}>
            {!isLockedView ? (
              <textarea
                rows={3}
                value={bodyVal}
                onChange={(e) => {
                  updateBlock(block.id, { sampleContent: e.target.value });
                  setWorkingTpl((prev) => ({
                    ...prev,
                    sampleBodyPrompt: e.target.value,
                  }));
                }}
                placeholder="মূল বক্তব্য লিখুন..."
                className={`w-full p-1.5 border border-dashed border-emerald-600/60 rounded bg-transparent focus:outline-none leading-relaxed ${alignClass}`}
              />
            ) : (
              <p
                className={`leading-relaxed whitespace-pre-wrap ${
                  block.position === 'center' ? '' : 'indent-6'
                }`}
              >
                {bodyVal}
              </p>
            )}
          </div>
        );
      }

      case 'attachments': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        const attLabel =
          block.customHeading !== undefined ? block.customHeading : 'সংযুক্তি:';
        const attItems =
          block.sampleContent !== undefined
            ? block.sampleContent
            : '১. বর্ণিত প্রতিবেদন ও ছক (০২ পাতা)।';
        return (
          <div className={`${alignClass} space-y-1`}>
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={attLabel}
                  onChange={(e) =>
                    updateBlock(block.id, { customHeading: e.target.value })
                  }
                  placeholder="সংযুক্তি:"
                  className={`font-bold w-full ${alignClass} ${editInputCls}`}
                />
                <textarea
                  rows={2}
                  value={attItems}
                  onChange={(e) =>
                    updateBlock(block.id, { sampleContent: e.target.value })
                  }
                  placeholder="সংযুক্তির তালিকা (প্রতি লাইনে একটি)..."
                  className={`w-full p-1 border border-dashed border-emerald-600/60 rounded bg-transparent focus:outline-none leading-snug ${alignClass}`}
                />
              </>
            ) : (
              <>
                {attLabel && <p className="font-bold mb-0.5">{attLabel}</p>}
                {attItems
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .map((line, idx) => (
                    <p key={idx} className="pl-2">
                      {line}
                    </p>
                  ))}
              </>
            )}
          </div>
        );
      }

      case 'signature': {
        const flexJustify =
          block.position === 'left'
            ? 'justify-start'
            : block.position === 'center'
            ? 'justify-center'
            : 'justify-end';
        const closingVal =
          block.sampleContent !== undefined
            ? block.sampleContent
            : workingTpl.defaultClosing;
        const sigNameVal = sf.sigName ?? `(${sampleSig.name})`;
        const sigDesignationVal = sf.sigDesignation ?? sampleSig.designation;
        const sigOfficeVal = sf.sigOffice ?? sampleSig.office;
        const sigPhoneLineVal = sf.sigPhoneLine ?? `ফোন: ${sampleSig.phone}`;

        return (
          <div className={`flex ${flexJustify} pt-2`}>
            <div
              className={`${
                isNarrow ? 'w-full' : 'w-64'
              } text-center leading-snug space-y-0.5`}
            >
              {!isLockedView ? (
                <>
                  <input
                    type="text"
                    value={closingVal}
                    onChange={(e) => {
                      updateBlock(block.id, { sampleContent: e.target.value });
                      setWorkingTpl((prev) => ({
                        ...prev,
                        defaultClosing: e.target.value,
                      }));
                    }}
                    placeholder="সমাপনী (যেমন: আপনার অনুগত,)"
                    className={`mb-3 text-center w-48 max-w-full ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={sigNameVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'sigName', e.target.value)
                    }
                    placeholder="(স্বাক্ষরকারীর নাম)"
                    className={`font-bold text-center w-full ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={sigDesignationVal}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'sigDesignation',
                        e.target.value
                      )
                    }
                    placeholder="পদবি"
                    className={`text-center w-full ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={sigOfficeVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'sigOffice', e.target.value)
                    }
                    placeholder="কার্যালয়"
                    className={`text-center w-full ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={sigPhoneLineVal}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'sigPhoneLine',
                        e.target.value
                      )
                    }
                    placeholder="ফোন: ..."
                    className={`text-center w-full text-[0.9em] ${editInputCls}`}
                  />
                </>
              ) : (
                <>
                  {closingVal && <p className="mb-4">{closingVal}</p>}
                  {sigNameVal && <p className="font-bold">{sigNameVal}</p>}
                  {sigDesignationVal && <p>{sigDesignationVal}</p>}
                  {sigOfficeVal && <p>{sigOfficeVal}</p>}
                  {sigPhoneLineVal && (
                    <p className="text-[0.9em]">{sigPhoneLineVal}</p>
                  )}
                </>
              )}
            </div>
          </div>
        );
      }

      case 'distribution': {
        const distMemoText =
          sf.distMemoText ?? `স্মারক নং: ${sampleHeader.memoPrefix}.২৬-১০৮/১(২)`;
        const distDateText =
          sf.distDateText ?? 'তারিখ: ২৭ নভেম্বর ২০২৬ খ্রিষ্টাব্দ';
        const distHeading =
          block.customHeading !== undefined
            ? block.customHeading
            : workingTpl.defaultDistributionHeading ||
              'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে:';
        const distItemsText =
          block.sampleContent !== undefined
            ? block.sampleContent
            : '১। পরিচালক (স্বাস্থ্য), ঢাকা বিভাগ, মহাখালী, ঢাকা।\n২। অফিস কপি / মাস্টার ফাইল।';

        return (
          <div className="space-y-1.5">
            <div className="flex justify-between items-start mb-1 flex-wrap gap-2">
              {!isLockedView ? (
                <>
                  <input
                    type="text"
                    value={distMemoText}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'distMemoText',
                        e.target.value
                      )
                    }
                    placeholder="স্মারক নং: .../১(২)"
                    className={`flex-1 min-w-[230px] ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={distDateText}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'distDateText',
                        e.target.value
                      )
                    }
                    placeholder="তারিখ: ..."
                    className={`w-56 text-right ${editInputCls}`}
                  />
                </>
              ) : (
                <>
                  <span>{distMemoText}</span>
                  <span>{distDateText}</span>
                </>
              )}
            </div>
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={distHeading}
                  onChange={(e) => {
                    updateBlock(block.id, { customHeading: e.target.value });
                    setWorkingTpl((prev) => ({
                      ...prev,
                      defaultDistributionHeading: e.target.value,
                    }));
                  }}
                  placeholder="অনুলিপি শিরোনাম..."
                  className={`font-bold w-full ${editInputCls}`}
                />
                <textarea
                  rows={3}
                  value={distItemsText}
                  onChange={(e) =>
                    updateBlock(block.id, { sampleContent: e.target.value })
                  }
                  placeholder="অনুলিপি তালিকা (প্রতি লাইনে একটি)..."
                  className="w-full p-1 border border-dashed border-emerald-600/60 rounded bg-transparent focus:outline-none leading-snug"
                />
              </>
            ) : (
              <>
                {distHeading && <p className="font-bold">{distHeading}</p>}
                <ol className="list-none space-y-0.5">
                  {distItemsText
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                </ol>
              </>
            )}
          </div>
        );
      }

      case 'cc_signature': {
        const flexJustify =
          block.position === 'left'
            ? 'justify-start'
            : block.position === 'center'
            ? 'justify-center'
            : 'justify-end';
        const ccSigNameVal = sf.ccSigName ?? `(${sampleSig.name})`;
        const ccSigDesignationVal =
          sf.ccSigDesignation ?? sampleSig.designation;
        const ccSigOfficeVal = sf.ccSigOffice ?? sampleSig.office;

        return (
          <div className={`flex ${flexJustify} pt-2`}>
            <div
              className={`${
                isNarrow ? 'w-full' : 'w-60'
              } text-center leading-snug space-y-0.5`}
            >
              {!isLockedView ? (
                <>
                  <input
                    type="text"
                    value={ccSigNameVal}
                    onChange={(e) =>
                      updateBlockSampleField(block.id, 'ccSigName', e.target.value)
                    }
                    placeholder="(স্বাক্ষরকারীর নাম)"
                    className={`font-bold text-center w-full ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={ccSigDesignationVal}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'ccSigDesignation',
                        e.target.value
                      )
                    }
                    placeholder="পদবি"
                    className={`text-center w-full ${editInputCls}`}
                  />
                  <input
                    type="text"
                    value={ccSigOfficeVal}
                    onChange={(e) =>
                      updateBlockSampleField(
                        block.id,
                        'ccSigOffice',
                        e.target.value
                      )
                    }
                    placeholder="কার্যালয়"
                    className={`text-center w-full ${editInputCls}`}
                  />
                </>
              ) : (
                <>
                  {ccSigNameVal && <p className="font-bold">{ccSigNameVal}</p>}
                  {ccSigDesignationVal && <p>{ccSigDesignationVal}</p>}
                  {ccSigOfficeVal && <p>{ccSigOfficeVal}</p>}
                </>
              )}
            </div>
          </div>
        );
      }

      case 'custom_block': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        return (
          <div className={`${alignClass} space-y-1`}>
            {!isLockedView ? (
              <>
                <input
                  type="text"
                  value={block.customHeading || ''}
                  onChange={(e) =>
                    updateBlock(block.id, {
                      customHeading: e.target.value,
                      labelBn: e.target.value.trim() || block.labelBn,
                    })
                  }
                  placeholder="অংশের শিরোনাম লিখুন..."
                  className={`font-bold w-full ${alignClass} ${editInputCls}`}
                />
                <textarea
                  rows={2}
                  value={block.sampleContent || ''}
                  onChange={(e) =>
                    updateBlock(block.id, { sampleContent: e.target.value })
                  }
                  placeholder="এই অংশে কী লেখা থাকবে তা লিখুন..."
                  className={`w-full p-1 border border-dashed border-emerald-600/60 rounded bg-transparent focus:outline-none ${alignClass}`}
                />
              </>
            ) : (
              <>
                {block.customHeading && (
                  <p className="font-bold">{block.customHeading}</p>
                )}
                {block.sampleContent && (
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {block.sampleContent}
                  </p>
                )}
              </>
            )}
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="bg-slate-100 dark:bg-slate-900 border-2 border-emerald-700 dark:border-emerald-600 rounded-xl p-4 sm:p-5 space-y-4 shadow-md">
      {/* Top Header Bar */}
      <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded">
              টেমপ্লেট ফরম্যাট স্টুডিও
            </span>
            {!isLockedView ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={workingTpl.nameBn}
                  onChange={(e) =>
                    setWorkingTpl((prev) => ({ ...prev, nameBn: e.target.value }))
                  }
                  placeholder="টেমপ্লেটের বাংলা নাম"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white border-b border-dashed border-emerald-600/60 bg-transparent focus:outline-none px-1"
                />
                <input
                  type="text"
                  value={workingTpl.nameEn}
                  onChange={(e) =>
                    setWorkingTpl((prev) => ({ ...prev, nameEn: e.target.value }))
                  }
                  placeholder="English Name"
                  className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 border-b border-dashed border-slate-400/60 bg-transparent focus:outline-none px-1"
                />
              </div>
            ) : (
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {workingTpl.nameBn} ({workingTpl.nameEn})
              </h3>
            )}
            {isLockedView && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-700 text-white rounded">
                <Lock className="w-3 h-3" />
                <span>চূড়ান্ত ফরম্যাট সংরক্ষিত</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            ধাপ ১: (ক) ব্লুপ্রিন্ট নিয়ম অথবা (খ) আপলোডকৃত ছবি থেকে প্রিভিউ পত্র তৈরি করুন → ধাপ ২: প্রিভিউ পত্রের অংশগুলো সরান (Move) ও আকার পরিবর্তন (Resize) করুন → ধাপ ৩: চূড়ান্ত ফরম্যাট লক ও সংরক্ষণ করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLockedView ? (
            <button
              type="button"
              onClick={() => setIsLockedView(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 rounded-md cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>আনলক ও পুনরায় সম্পাদনা</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAndLock}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {isSaving
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'চূড়ান্ত ফরম্যাট লক ও সংরক্ষণ করুন'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onUseTemplate(buildFinalizedTemplateObject())}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 rounded-md cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>এই ফরম্যাটে পত্র লিখুন</span>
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

      {/* STEP 1: CHOOSE METHOD TO CREATE PREVIEW LETTER: (a) Template Blueprint, (b) Uploaded Picture + AI, or Alternative Upload */}
      <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wide">
              ধাপ ১: প্রিভিউ পত্র তৈরির পদ্ধতি নির্বাচন করুন (২টি মূল অপশন + বিকল্প আপলোড)
            </h4>
            <p className="text-[11px] text-slate-500">
              যেকোনো একটি পদ্ধতি ব্যবহার করে নিচের A4 প্রিভিউ পত্রটি তৈরি করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Option (a) Tab Button */}
            <button
              type="button"
              onClick={() => setActiveMethod('blueprint')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                activeMethod === 'blueprint'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-emerald-600'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>(ক) ধাপে ধাপে টেমপ্লেট ব্লুপ্রিন্ট</span>
            </button>

            {/* Option (b) Tab Button */}
            <button
              type="button"
              onClick={() => setActiveMethod('image')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                activeMethod === 'image'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-emerald-600'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>(খ) ছবি আপলোড ও এআই প্রিভিউ</span>
            </button>

            {/* Alternative Option to Upload Tab Button */}
            <button
              type="button"
              onClick={() => setActiveMethod('alt_upload')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                activeMethod === 'alt_upload'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-emerald-600'
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>বিকল্প আপলোড অপশন</span>
            </button>
          </div>
        </div>

        {/* PANEL FOR OPTION (a): TEMPLATE BLUEPRINT (STEP-BY-STEP RULES -> EDIT -> SAVE -> GENERATE PREVIEW LETTER) */}
        {activeMethod === 'blueprint' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/80 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div>
                <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-emerald-700" />
                  <span>
                    (ক) ফরম্যাটটি যেভাবে ধাপে ধাপে গঠিত হয় (Step-by-Step Format Blueprint)
                  </span>
                </h5>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ধাপগুলো সম্পাদনা (Edit) করে সংরক্ষণ (Save) করুন, তারপর এই ব্লুপ্রিন্ট নিয়ম অনুসরণ করে প্রিভিউ পত্র তৈরি করুন।
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isEditingBlueprint ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingBlueprint(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 rounded-md cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>ব্লুপ্রিন্ট সম্পাদনা করুন (Edit)</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleResetBlueprintToDefault}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>ডিফল্ট ধাপ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingBlueprint(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>বাতিল</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingBlueprint}
                      onClick={handleSaveBlueprintRules}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        {isSavingBlueprint
                          ? 'সংরক্ষণ হচ্ছে...'
                          : 'ব্লুপ্রিন্ট সংরক্ষণ করুন (Save)'}
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={isGeneratingFromBlueprint}
                  onClick={() => void handleGeneratePreviewFromBlueprint(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-md cursor-pointer disabled:opacity-60 shadow-2xs"
                >
                  {isGeneratingFromBlueprint ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isGeneratingFromBlueprint
                      ? 'প্রিভিউ পত্র তৈরি হচ্ছে...'
                      : 'ব্লুপ্রিন্ট নিয়ম অনুযায়ী প্রিভিউ পত্র তৈরি করুন'}
                  </span>
                </button>
              </div>
            </div>

            {blueprintSavedMessage && (
              <div className="px-3 py-2 text-xs bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>{blueprintSavedMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBlueprintSavedMessage(null)}
                  className="text-emerald-700 hover:underline cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
            )}

            {/* Step-by-Step Rules List (Read Mode vs Edit Mode) */}
            {!isEditingBlueprint ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {blueprintSteps.map((st, idx) => (
                  <div
                    key={`bp_view_${idx}`}
                    className="flex items-start gap-2.5 p-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg"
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
              <div className="space-y-3 p-3 bg-slate-50 dark:bg-slate-900/50 border border-emerald-300 dark:border-emerald-800 rounded-lg">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {blueprintSteps.map((st, idx) => (
                    <div
                      key={`bp_edit_${idx}`}
                      className="p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {toBengaliDigits(idx + 1)}
                          </span>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            ধাপ {toBengaliDigits(idx + 1)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveBlueprintStep(idx, -1)}
                            className="p-1 bg-slate-100 dark:bg-slate-800 rounded hover:bg-slate-200 disabled:opacity-35 cursor-pointer"
                            title="উপরে তুলুন"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === blueprintSteps.length - 1}
                            onClick={() => handleMoveBlueprintStep(idx, 1)}
                            className="p-1 bg-slate-100 dark:bg-slate-800 rounded hover:bg-slate-200 disabled:opacity-35 cursor-pointer"
                            title="নিচে নামান"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={blueprintSteps.length <= 1}
                            onClick={() => handleDeleteBlueprintStep(idx)}
                            className="p-1 text-red-600 bg-slate-100 dark:bg-slate-800 rounded hover:bg-red-50 disabled:opacity-35 cursor-pointer"
                            title="মুছুন"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={st.title}
                        onChange={(e) =>
                          handleUpdateBlueprintStep(
                            idx,
                            'title',
                            e.target.value
                          )
                        }
                        placeholder="ধাপের শিরোনাম (যেমন: অফিস হেডার, স্মারক ও তারিখ)"
                        className="w-full px-2.5 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-emerald-600"
                      />
                      <textarea
                        rows={2}
                        value={st.detail}
                        onChange={(e) =>
                          handleUpdateBlueprintStep(
                            idx,
                            'detail',
                            e.target.value
                          )
                        }
                        placeholder="এই ধাপের নিয়ম ও অবস্থান বিস্তারিত লিখুন..."
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  ))}
                </div>

                {/* Overall Drafting Rules field inside Blueprint Editor */}
                <div className="space-y-1 pt-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    খসড়া প্রণয়ন ও ভাষাগত নিয়মাবলি (Drafting Rules):
                  </label>
                  <textarea
                    rows={2}
                    value={draftingRulesText}
                    onChange={(e) => setDraftingRulesText(e.target.value)}
                    placeholder="এই ফরম্যাটে পত্র তৈরির সময় এআই যে বিশেষ নিয়মগুলো মেনে চলবে..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAddBlueprintStep}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>নতুন ধাপ যোগ করুন</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSavingBlueprint}
                      onClick={handleSaveBlueprintRules}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        {isSavingBlueprint
                          ? 'সংরক্ষণ হচ্ছে...'
                          : 'ব্লুপ্রিন্ট সংরক্ষণ করুন (Save)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isGeneratingFromBlueprint}
                      onClick={() => void handleGeneratePreviewFromBlueprint(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>সংরক্ষণ ও প্রিভিউ পত্র তৈরি করুন</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PANEL FOR OPTION (b): UPLOADED PICTURE + AI GENERATE PREVIEW LETTER */}
        {activeMethod === 'image' && (
          <div className="space-y-3">
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-emerald-700" />
                  <span>
                    (খ) নমুনা পত্রের ছবি আপলোড করুন এবং এআই দিয়ে প্রিভিউ পত্র তৈরি করুন
                  </span>
                </h5>
                <p className="text-[11px] text-slate-500">
                  যেকোনো সরকারি বা দাপ্তরিক পত্রের ছবি (JPG, PNG, WebP) আপলোড করলে এআই তার প্রতিটি অংশের অবস্থান ও আকার অনুকরণ করে নিচের A4 প্রিভিউ পত্র তৈরি করবে।
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleImageFileSelect(e, true)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isAnalyzingImage}
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadedImageMeta
                      ? 'নতুন ছবি নির্বাচন করুন'
                      : 'পত্রের ছবি আপলোড করুন'}
                  </span>
                </button>

                {uploadedImageMeta && (
                  <button
                    type="button"
                    disabled={isAnalyzingImage}
                    onClick={() =>
                      void runImageLayoutAnalysis(
                        uploadedImageMeta.base64,
                        uploadedImageMeta.mimeType
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {isAnalyzingImage ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {isAnalyzingImage
                        ? 'এআই প্রিভিউ তৈরি করছে...'
                        : 'এআই দিয়ে প্রিভিউ পত্র তৈরি করুন'}
                    </span>
                  </button>
                )}

                {uploadedImagePreview && (
                  <button
                    type="button"
                    onClick={() =>
                      setShowRefImageSideBySide(!showRefImageSideBySide)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>
                      {showRefImageSideBySide
                        ? 'ছবিটি পাশে লুকান'
                        : 'ছবিটি পাশে দেখুন'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {imageAnalysisStatus && (
              <div className="px-3 py-2 text-xs bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                {isAnalyzingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                )}
                <span>{imageAnalysisStatus}</span>
              </div>
            )}

            {imageAnalysisError && (
              <div className="px-3 py-2 text-xs bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{imageAnalysisError}</span>
                </div>
                {uploadedImageMeta && (
                  <button
                    type="button"
                    onClick={() =>
                      void runImageLayoutAnalysis(
                        uploadedImageMeta.base64,
                        uploadedImageMeta.mimeType
                      )
                    }
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                  >
                    পুনরায় চেষ্টা করুন
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* PANEL FOR ALTERNATIVE UPLOAD OPTION */}
        {activeMethod === 'alt_upload' && (
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileUp className="w-4 h-4 text-emerald-700" />
                  <span>
                    বিকল্প আপলোড অপশন (ফরম্যাট JSON ফাইল, ব্লুপ্রিন্ট টেক্সট ফাইল বা নমুনা ছবি আপলোড)
                  </span>
                </h5>
                <p className="text-[11px] text-slate-500">
                  সংরক্ষিত ফরম্যাট ফাইল (.json), ধাপে ধাপে নিয়মের টেক্সট ফাইল (.txt / .md), অথবা যেকোনো পত্রের ছবি (.jpg / .png) সরাসরি আপলোড করে প্রিভিউ পত্র তৈরি করুন।
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={altFileInputRef}
                  type="file"
                  accept=".json,.txt,.md,image/png,image/jpeg,image/webp"
                  onChange={handleAlternativeFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => altFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>ফরম্যাট ফাইল / টেক্সট / ছবি আপলোড করুন</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadFormatJson}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                  title="বর্তমান ফরম্যাট ও ব্লুপ্রিন্ট ফাইল ডাউনলোড করুন"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>বর্তমান ফরম্যাট ফাইল ডাউনলোড (.json)</span>
                </button>
              </div>
            </div>

            {altUploadStatus && (
              <div className="px-3 py-2 text-xs bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                <span>{altUploadStatus}</span>
              </div>
            )}

            {altUploadError && (
              <div className="px-3 py-2 text-xs bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded text-red-800 dark:text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{altUploadError}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* STEP 2 TOOLBAR: MOVEABLE & RESIZEABLE A4 PREVIEW LETTER CONTROLS */}
      <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Maximize2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                ধাপ ২: প্রিভিউ পত্রের অংশগুলো স্থানান্তর (Move) ও আকার পরিবর্তন (Resize) করুন
              </span>
            </h4>
            <p className="text-[11px] text-slate-500">
              প্রতিটি অংশ টেনে উপরে-নিচে বা বামে-মাঝে-ডানে সরান এবং প্রস্থ (Width %), ফন্ট আকার বা নিচের ডান কোণার রিসাইজ হ্যান্ডেল টেনে আকার পরিবর্তন করুন।
            </p>
          </div>

          {!isLockedView && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddPartPanel(!showAddPartPanel)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>নতুন অংশ যোগ করুন</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setBlocks(
                    normalizeBlocks(getDefaultTemplateBlocks(workingTpl))
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>ডিফল্ট ফরম্যাট</span>
              </button>

              {isBuiltInTemplate && onResetToDefault && (
                <button
                  type="button"
                  onClick={() => onResetToDefault(workingTpl.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 rounded hover:bg-amber-100 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>সম্পূর্ণ রিসেট</span>
                </button>
              )}
            </div>
          )}
        </div>

        {previewGeneratedNotice && (
          <div className="px-3 py-2 text-xs bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{previewGeneratedNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewGeneratedNotice(null)}
              className="text-emerald-700 hover:underline cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Simple Add Part Panel (Manual Name + Content, or Missing Standard Parts) */}
        {!isLockedView && showAddPartPanel && (
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg space-y-3">
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                নিজে নতুন অংশ লিখুন (অংশের নাম ও ভেতরের লেখা):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={manualPartName}
                  onChange={(e) => setManualPartName(e.target.value)}
                  placeholder="অংশের নাম (যেমন: দৃষ্টি আকর্ষণ / বিশেষ দ্রষ্টব্য)"
                  className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  type="text"
                  value={manualPartContent}
                  onChange={(e) => setManualPartContent(e.target.value)}
                  placeholder="এই অংশে কী লেখা থাকবে তা লিখুন..."
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    অবস্থান:
                  </span>
                  {(
                    [
                      { v: 'left', l: 'বামে' },
                      { v: 'center', l: 'মাঝে' },
                      { v: 'right', l: 'ডানে' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() => setManualPartPosition(opt.v)}
                      className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                        manualPartPosition === opt.v
                          ? 'bg-emerald-700 text-white font-semibold'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddManualPart}
                    disabled={
                      !manualPartName.trim() && !manualPartContent.trim()
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>পত্রে যোগ করুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddPartPanel(false)}
                    className="px-2.5 py-1.5 text-xs text-slate-600 bg-slate-200 dark:bg-slate-800 dark:text-slate-300 rounded cursor-pointer"
                  >
                    বাতিল
                  </button>
                </div>
              </div>
            </div>

            {missingStandardParts.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  অথবা প্রচলিত দাপ্তরিক অংশ যোগ করুন:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {missingStandardParts.map((part) => (
                    <button
                      key={part.type}
                      type="button"
                      onClick={() => handleAddStandardPart(part.type)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 rounded cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-emerald-700" />
                      <span>{part.labelBn.split('(')[0].trim()}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Preview Area: Optional Uploaded Reference Image + Moveable & Resizeable A4 Example Letter */}
      <div
        className={`grid grid-cols-1 ${
          uploadedImagePreview && showRefImageSideBySide
            ? 'xl:grid-cols-12'
            : ''
        } gap-4 items-start`}
      >
        {uploadedImagePreview && showRefImageSideBySide && (
          <div className="xl:col-span-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                আপলোড করা নমুনা ছবি
              </span>
              <button
                type="button"
                onClick={() => setShowRefImageSideBySide(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                লুকান
              </button>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden bg-slate-50">
              <img
                src={uploadedImagePreview}
                alt="আপলোড করা পত্রের নমুনা"
                className="w-full h-auto max-h-[680px] object-contain"
              />
            </div>
          </div>
        )}

        <div
          className={`${
            uploadedImagePreview && showRefImageSideBySide
              ? 'xl:col-span-8'
              : ''
          } overflow-x-auto py-4 px-2 bg-slate-200/80 dark:bg-slate-950/80 rounded-lg border border-slate-300 dark:border-slate-800`}
        >
          <div
            ref={a4SheetRef}
            className="a4-document-sheet font-bengali-serif text-black bg-white relative"
            style={{
              paddingTop: '18mm',
              paddingBottom: '18mm',
              paddingLeft: '22mm',
              paddingRight: '18mm',
              fontSize: '11.5pt',
            }}
          >
            <div className="space-y-3.5">
              {enabledBlocks.map((block, index) => {
                const isDragTarget = dragOverBlockId === block.id;
                const isResizingThis = resizingState?.blockId === block.id;
                const sizePreset = getBlockSizePreset(block);
                const containerStyle = getBlockContainerStyle(block);
                const currentWidthPct = block.widthPercent ?? 100;
                const currentFontPt = block.fontSizePt ?? 11.5;

                return (
                  <div
                    key={block.id}
                    draggable={!isLockedView && !resizingState}
                    onDragStart={() => {
                      if (!isLockedView) setDraggedBlockId(block.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (
                        !isLockedView &&
                        draggedBlockId &&
                        draggedBlockId !== block.id
                      ) {
                        setDragOverBlockId(block.id);
                      }
                    }}
                    onDrop={() => handleDropBlock(block.id)}
                    onDragEnd={() => {
                      setDraggedBlockId(null);
                      setDragOverBlockId(null);
                    }}
                    style={containerStyle}
                    className={`transition-all rounded relative group ${
                      isLockedView
                        ? ''
                        : `p-2.5 border ${
                            isDragTarget || isResizingThis
                              ? 'border-2 border-emerald-600 bg-emerald-50/40'
                              : 'border-dashed border-slate-300 hover:border-emerald-600 bg-white'
                          }`
                    }`}
                  >
                    {/* Move & Resize Control Header */}
                    {!isLockedView && (
                      <div className="no-print flex flex-wrap items-center justify-between gap-1.5 mb-2 pb-1.5 border-b border-slate-200 font-sans text-[11px]">
                        {/* Drag Handle + Editable Part Name */}
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-emerald-700 shrink-0"
                            title="টেনে উপরে বা নিচে সরান (Drag to Move)"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                          <div className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                            <Pencil className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
                            <input
                              type="text"
                              value={block.labelBn}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  labelBn: e.target.value,
                                  ...(block.type === 'custom_block'
                                    ? { customHeading: e.target.value }
                                    : {}),
                                })
                              }
                              title="অংশের নাম পরিবর্তন করুন"
                              className="bg-transparent font-bold text-emerald-900 focus:outline-none w-32 sm:w-40 text-[11px]"
                            />
                          </div>
                        </div>

                        {/* Move, Align, Width/Font Resize & Remove */}
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMoveBlock(block.id, 'up')}
                            className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded disabled:opacity-35 cursor-pointer"
                            title="উপরে সরান"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={index === enabledBlocks.length - 1}
                            onClick={() => handleMoveBlock(block.id, 'down')}
                            className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded disabled:opacity-35 cursor-pointer"
                            title="নিচে সরান"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>

                          <span className="text-slate-300 mx-0.5">|</span>

                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, { position: 'left' })
                            }
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              block.position === 'left'
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                            title="বামে সরান"
                          >
                            <AlignLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, { position: 'center' })
                            }
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              block.position === 'center'
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                            title="মাঝখানে সরান"
                          >
                            <AlignCenter className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, { position: 'right' })
                            }
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              block.position === 'right'
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                            title="ডানে সরান"
                          >
                            <AlignRight className="w-3 h-3" />
                          </button>

                          {(block.type === 'main_body' ||
                            block.type === 'distribution') && (
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, { position: 'full' })
                              }
                              className={`px-1.5 py-0.5 rounded cursor-pointer ${
                                block.position === 'full'
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                              title="পূর্ণ প্রস্থ"
                            >
                              <AlignJustify className="w-3 h-3" />
                            </button>
                          )}

                          {(block.type === 'memo_date' ||
                            block.type === 'header') && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, { position: 'split' })
                                }
                                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                                  block.position === 'split'
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                                title="বাম ও ডান দুই পাশে"
                              >
                                <ArrowLeftRight className="w-3 h-3" />
                              </button>
                              {block.position === 'split' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(block.id, {
                                      swapSplitSides: !block.swapSplitSides,
                                    })
                                  }
                                  className="px-1.5 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded cursor-pointer"
                                  title="বাম ও ডান দিক বদল করুন"
                                >
                                  দিক বদল
                                </button>
                              )}
                            </>
                          )}

                          <span className="text-slate-300 mx-0.5">|</span>

                          {/* Quick Size Preset: ছোট / মাঝারি / বড় */}
                          {(
                            [
                              { key: 'small', label: 'ছোট' },
                              { key: 'medium', label: 'মাঝারি' },
                              { key: 'large', label: 'বড়' },
                            ] as const
                          ).map((sz) => (
                            <button
                              key={sz.key}
                              type="button"
                              onClick={() =>
                                updateBlock(
                                  block.id,
                                  applySizePresetToBlock(block, sz.key)
                                )
                              }
                              className={`px-1.5 py-0.5 rounded cursor-pointer ${
                                sizePreset === sz.key
                                  ? 'bg-slate-800 text-white font-semibold'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                            >
                              {sz.label}
                            </button>
                          ))}

                          {/* Fine Width Resize & Font Resize Controls */}
                          <div className="inline-flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded text-[10px] text-slate-700">
                            <span>প্রস্থ:</span>
                            <input
                              type="range"
                              min={35}
                              max={100}
                              step={5}
                              value={currentWidthPct}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  widthPercent: Number(e.target.value),
                                })
                              }
                              className="w-12 accent-emerald-700 cursor-pointer"
                              title={`প্রস্থ রিসাইজ করুন (${currentWidthPct}%)`}
                            />
                            <span className="font-semibold w-7 text-right">
                              {toBengaliDigits(currentWidthPct)}%
                            </span>
                          </div>

                          <div className="inline-flex items-center gap-0.5 bg-slate-100 px-1 py-0.5 rounded text-[10px] text-slate-700">
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, {
                                  fontSizePt: Math.max(
                                    9,
                                    Math.round((currentFontPt - 0.5) * 2) / 2
                                  ),
                                })
                              }
                              className="px-1 hover:bg-slate-200 rounded font-bold cursor-pointer"
                              title="ফন্ট ছোট করুন"
                            >
                              A-
                            </button>
                            <span className="px-0.5 font-semibold">
                              {toBengaliDigits(currentFontPt)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, {
                                  fontSizePt: Math.min(
                                    16,
                                    Math.round((currentFontPt + 0.5) * 2) / 2
                                  ),
                                })
                              }
                              className="px-1 hover:bg-slate-200 rounded font-bold cursor-pointer"
                              title="ফন্ট বড় করুন"
                            >
                              A+
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveBlock(block.id)}
                            className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer ml-0.5"
                            title="এই অংশটি সরান"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Example Letter Part Body */}
                    {renderExamplePartContent(block)}

                    {/* Corner Drag-to-Resize Handle */}
                    {!isLockedView && (
                      <div
                        onMouseDown={(e) => handleStartResize(e, block)}
                        title="টেনে প্রস্থ ও উচ্চতা রিসাইজ করুন (Drag to Resize)"
                        className="no-print absolute bottom-0.5 right-0.5 w-4 h-4 flex items-center justify-center rounded-tl bg-emerald-600/80 hover:bg-emerald-700 text-white cursor-nwse-resize opacity-70 group-hover:opacity-100 transition-opacity"
                      >
                        <Maximize2 className="w-2.5 h-2.5 rotate-90" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* STEP 3: FINALIZE & SAVE FINAL FORMAT BAR */}
      <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-slate-900 dark:text-white">
            {isLockedView
              ? '🔒 ধাপ ৩ সম্পন্ন: এই চূড়ান্ত ফরম্যাটটি সংরক্ষিত আছে এবং পরবর্তী সকল পত্রে কঠোরভাবে অনুসরণ করা হবে।'
              : 'ধাপ ৩: প্রিভিউ পত্রের অবস্থান ও আকার চূড়ান্ত হলে ফরম্যাটটি লক ও সংরক্ষণ করুন'}
          </p>
          <p className="text-[11px] text-slate-500">
            চূড়ান্ত ফরম্যাট সংরক্ষণ করলে পরবর্তীতে এই টেমপ্লেটে যতগুলো পত্র তৈরি, প্রিন্ট বা ডাউনলোড করবেন তার সবগুলো হুবহু এই কাঠামো অনুসরণ করবে।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLockedView && (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAndLock}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {isSaving
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'চূড়ান্ত ফরম্যাট লক ও সংরক্ষণ করুন'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onUseTemplate(buildFinalizedTemplateObject())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 rounded-md cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>এই চূড়ান্ত ফরম্যাটে পত্র তৈরি করুন</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 rounded-md hover:bg-slate-300 cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      </div>
    </div>
  );
};

interface FinalizedTemplateA4PreviewProps {
  template: DocumentTypeConfig;
  showBlockLabels?: boolean;
}

/**
 * Renders the exact finalized A4 preview letter for a template, faithfully
 * mirroring the locked A4 preview from A4TemplateLayoutEditor (block order,
 * positions, widthPercent, fontSizePt, minHeightPx, swapSplitSides, edited
 * sample content, and custom blocks).
 */
export const FinalizedTemplateA4Preview: React.FC<
  FinalizedTemplateA4PreviewProps
> = ({ template: rawTemplate, showBlockLabels = false }) => {
  const template = useMemo(() => deepNormalizeNFC(rawTemplate), [rawTemplate]);
  const sampleHeader = useMemo(
    () => deepNormalizeNFC(DEFAULT_OFFICE_HEADERS[0]),
    []
  );
  const sampleSig = useMemo(() => deepNormalizeNFC(DEFAULT_SIGNATURES[0]), []);
  const enabledBlocks = getEffectiveTemplateBlocks(
    template.blockLayout,
    template
  ).filter((b) => b.enabled);

  const renderFinalizedBlockContent = (block: TemplateSectionBlock) => {
    const isNarrow =
      block.widthPercent !== undefined && block.widthPercent < 90;
    const sf = block.sampleFields || {};

    switch (block.type) {
      case 'header': {
        const countryNameVal = sf.countryName ?? sampleHeader.countryName;
        const ministryVal = sf.ministry ?? sampleHeader.ministry;
        const directorateVal = sf.directorate ?? sampleHeader.directorate;
        const officeNameVal = sf.officeName ?? sampleHeader.officeName;
        const officeAddressLines = (
          sf.officeAddress ??
          getRenderableHeaderAddressLines(sampleHeader.officeAddress).join('\n')
        )
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        if (block.position === 'split') {
          const splitSigNameVal = sf.splitSigName ?? sampleSig.name;
          const splitSigDesignationVal =
            sf.splitSigDesignation ?? sampleSig.designation;
          const splitSigPhoneLineVal =
            sf.splitSigPhoneLine ?? `ফোন: ${sampleSig.phone}`;
          const splitSigEmailLineVal =
            sf.splitSigEmailLine ?? `ইমেইল: ${sampleSig.email}`;

          const leftCol = (
            <div className="text-left">
              {countryNameVal && <p className="font-bold">{countryNameVal}</p>}
              {ministryVal && <p>{ministryVal}</p>}
              {officeNameVal && <p className="font-semibold">{officeNameVal}</p>}
              {officeAddressLines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          );
          const rightCol = (
            <div className="text-right">
              {splitSigNameVal && <p className="font-bold">{splitSigNameVal}</p>}
              {splitSigDesignationVal && <p>{splitSigDesignationVal}</p>}
              {splitSigPhoneLineVal && (
                <p className="text-[0.9em]">{splitSigPhoneLineVal}</p>
              )}
              {splitSigEmailLineVal && (
                <p className="text-[0.9em]">{splitSigEmailLineVal}</p>
              )}
            </div>
          );
          return (
            <div className="flex justify-between items-start gap-2 pb-1.5 border-b border-slate-300">
              {block.swapSplitSides ? (
                <>
                  {rightCol}
                  {leftCol}
                </>
              ) : (
                <>
                  {leftCol}
                  {rightCol}
                </>
              )}
            </div>
          );
        }

        const alignClass =
          block.position === 'left'
            ? 'text-left'
            : block.position === 'right'
            ? 'text-right'
            : 'text-center';
        return (
          <div className={`${alignClass} leading-snug`}>
            {countryNameVal && (
              <p className="font-bold text-[1.12em]">{countryNameVal}</p>
            )}
            {ministryVal && <p>{ministryVal}</p>}
            {directorateVal && <p>{directorateVal}</p>}
            {officeNameVal && <p className="font-semibold">{officeNameVal}</p>}
            {officeAddressLines.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        );
      }

      case 'memo_date': {
        const memoPrefixLabel =
          block.customHeading !== undefined
            ? block.customHeading
            : template.layoutStyle === 'do_letter'
            ? 'আধা-সরকারি পত্র নং: '
            : 'স্মারক নং: ';
        const memoNumberText =
          sf.memoNumberText ?? `${sampleHeader.memoPrefix}.২৬-১০৮`;
        const dateLabelText = sf.dateLabel ?? 'তারিখ:';
        const dateBnText = sf.dateBn ?? '১২ অগ্রহায়ণ ১৪৩৩ বঙ্গাব্দ';
        const dateEnText = sf.dateEn ?? '২৭ নভেম্বর ২০২৬ খ্রিষ্টাব্দ';

        const memoNode = (
          <span>
            {memoPrefixLabel}
            {memoNumberText}
          </span>
        );

        const dateNode = (
          <div className="inline-flex items-center">
            {dateLabelText && <span className="mr-1.5">{dateLabelText}</span>}
            <div className="text-center">
              {dateBnText && (
                <div className="border-b border-black pb-0.5">{dateBnText}</div>
              )}
              {dateEnText && <div className="pt-0.5">{dateEnText}</div>}
            </div>
          </div>
        );

        if (block.position === 'split') {
          return (
            <div className="flex justify-between items-start gap-3 flex-wrap">
              {block.swapSplitSides ? (
                <>
                  <div className="text-left">{dateNode}</div>
                  <div className="text-right">{memoNode}</div>
                </>
              ) : (
                <>
                  <div className="text-left">{memoNode}</div>
                  <div className="text-right">{dateNode}</div>
                </>
              )}
            </div>
          );
        }

        const alignClass =
          block.position === 'center'
            ? 'text-center items-center'
            : block.position === 'right'
            ? 'text-right items-end'
            : 'text-left items-start';
        return (
          <div className={`flex flex-col space-y-1 ${alignClass}`}>
            {memoNode}
            {dateNode}
          </div>
        );
      }

      case 'document_title': {
        const headingVal =
          block.customHeading !== undefined
            ? block.customHeading
            : getCenteredTitleForLayout(template.layoutStyle, template.nameBn);
        const alignClass =
          block.position === 'left'
            ? 'text-left'
            : block.position === 'right'
            ? 'text-right'
            : 'text-center';
        return (
          <div className={`py-0.5 ${alignClass}`}>
            {headingVal && (
              <h2 className="font-bold text-[1.15em] underline underline-offset-4">
                {headingVal}
              </h2>
            )}
          </div>
        );
      }

      case 'recipient': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        const headingVal =
          block.customHeading !== undefined ? block.customHeading : 'বরাবর,';
        const recipientLines = (
          block.sampleContent !== undefined
            ? block.sampleContent
            : 'সিভিল সার্জন\nসিভিল সার্জনের কার্যালয়, শরীয়তপুর।'
        )
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        return (
          <div className={`${alignClass} leading-snug`}>
            {headingVal && <p className="font-semibold mb-0.5">{headingVal}</p>}
            {recipientLines.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        );
      }

      case 'subject': {
        const justifyClass =
          block.position === 'center'
            ? 'justify-center text-center'
            : block.position === 'right'
            ? 'justify-end text-right'
            : 'justify-start text-left';
        const subjectLabel =
          block.customHeading !== undefined ? block.customHeading : 'বিষয়:';
        const subText =
          block.sampleContent !== undefined
            ? block.sampleContent
            : template.sampleSubject || `${template.nameBn} সংক্রান্ত।`;
        return (
          <div className={`flex items-baseline gap-1.5 ${justifyClass}`}>
            {subjectLabel && (
              <span className="font-bold shrink-0">{subjectLabel}</span>
            )}
            <span className="font-bold">{subText}</span>
          </div>
        );
      }

      case 'reference': {
        const justifyClass =
          block.position === 'center'
            ? 'justify-center text-center'
            : block.position === 'right'
            ? 'justify-end text-right'
            : 'justify-start text-left';
        const refLabel =
          block.customHeading !== undefined ? block.customHeading : 'সূত্র:';
        const refSample =
          block.sampleContent !== undefined
            ? block.sampleContent
            : 'স্মারক নং- ৪৫.০১.৮৬০০.০০০.০১.০০১.২৬-০৫৪; তারিখ: ১০ নভেম্বর ২০২৬ খ্রি.';
        return (
          <div className={`flex items-baseline gap-1.5 ${justifyClass}`}>
            {refLabel && <span className="font-bold shrink-0">{refLabel}</span>}
            <span>{refSample}</span>
          </div>
        );
      }

      case 'salutation': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        const salVal =
          block.sampleContent !== undefined
            ? block.sampleContent
            : template.defaultSalutation || 'মহোদয়,';
        return (
          <div className={alignClass}>
            {salVal && <p>{salVal}</p>}
          </div>
        );
      }

      case 'main_body': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : block.position === 'left'
            ? 'text-left'
            : 'text-justify';
        const bodyVal =
          block.sampleContent !== undefined
            ? block.sampleContent
            : template.sampleBodyPrompt ||
              'উপর্যুক্ত বিষয়ের পরিপ্রেক্ষিতে জানানো যাচ্ছে যে, অত্র কার্যালয়ের দাপ্তরিক কার্যক্রম সুষ্ঠুভাবে পরিচালনার লক্ষ্যে প্রয়োজনীয় ব্যবস্থা গ্রহণের জন্য অনুরোধ করা হলো।';
        return (
          <div className={alignClass}>
            <p
              className={`leading-relaxed whitespace-pre-wrap ${
                block.position === 'center' ? '' : 'indent-5'
              }`}
            >
              {bodyVal}
            </p>
          </div>
        );
      }

      case 'attachments': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        const attLabel =
          block.customHeading !== undefined ? block.customHeading : 'সংযুক্তি:';
        const attLines = (
          block.sampleContent !== undefined
            ? block.sampleContent
            : '১. বর্ণিত প্রতিবেদন ও ছক (০২ পাতা)।'
        )
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        return (
          <div className={alignClass}>
            {attLabel && <p className="font-bold mb-0.5">{attLabel}</p>}
            {attLines.map((line, i) => (
              <p key={i} className="pl-2">
                {line}
              </p>
            ))}
          </div>
        );
      }

      case 'signature': {
        const flexJustify =
          block.position === 'left'
            ? 'justify-start'
            : block.position === 'center'
            ? 'justify-center'
            : 'justify-end';
        const closingVal =
          block.sampleContent !== undefined
            ? block.sampleContent
            : template.defaultClosing;
        const sigNameVal = sf.sigName ?? `(${sampleSig.name})`;
        const sigDesignationVal = sf.sigDesignation ?? sampleSig.designation;
        const sigOfficeVal = sf.sigOffice ?? sampleSig.office;
        const sigPhoneLineVal = sf.sigPhoneLine ?? `ফোন: ${sampleSig.phone}`;
        return (
          <div className={`flex ${flexJustify} pt-1.5`}>
            <div
              className={`${
                isNarrow ? 'w-full' : 'w-48'
              } text-center leading-snug`}
            >
              {closingVal && <p className="mb-3">{closingVal}</p>}
              {sigNameVal && <p className="font-bold">{sigNameVal}</p>}
              {sigDesignationVal && <p>{sigDesignationVal}</p>}
              {sigOfficeVal && <p>{sigOfficeVal}</p>}
              {sigPhoneLineVal && (
                <p className="text-[0.9em]">{sigPhoneLineVal}</p>
              )}
            </div>
          </div>
        );
      }

      case 'distribution': {
        const distMemoText =
          sf.distMemoText ?? `স্মারক নং: ${sampleHeader.memoPrefix}.২৬-১০৮/১(২)`;
        const distDateText =
          sf.distDateText ?? 'তারিখ: ২৭ নভেম্বর ২০২৬ খ্রিষ্টাব্দ';
        const distHeading =
          block.customHeading !== undefined
            ? block.customHeading
            : template.defaultDistributionHeading ||
              'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে:';
        const distLines = (
          block.sampleContent !== undefined
            ? block.sampleContent
            : '১। পরিচালক (স্বাস্থ্য), ঢাকা বিভাগ, মহাখালী, ঢাকা।\n২। অফিস কপি / মাস্টার ফাইল।'
        )
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        return (
          <div className="space-y-1">
            {(distMemoText || distDateText) && (
              <div className="flex justify-between items-start mb-1 flex-wrap gap-2">
                <span>{distMemoText}</span>
                <span>{distDateText}</span>
              </div>
            )}
            {distHeading && <p className="font-bold">{distHeading}</p>}
            <ol className="list-none space-y-0.5">
              {distLines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </div>
        );
      }

      case 'cc_signature': {
        const flexJustify =
          block.position === 'left'
            ? 'justify-start'
            : block.position === 'center'
            ? 'justify-center'
            : 'justify-end';
        const ccSigNameVal = sf.ccSigName ?? `(${sampleSig.name})`;
        const ccSigDesignationVal =
          sf.ccSigDesignation ?? sampleSig.designation;
        const ccSigOfficeVal = sf.ccSigOffice ?? sampleSig.office;
        return (
          <div className={`flex ${flexJustify} pt-1.5`}>
            <div
              className={`${
                isNarrow ? 'w-full' : 'w-44'
              } text-center leading-snug`}
            >
              {ccSigNameVal && <p className="font-bold">{ccSigNameVal}</p>}
              {ccSigDesignationVal && <p>{ccSigDesignationVal}</p>}
              {ccSigOfficeVal && <p>{ccSigOfficeVal}</p>}
            </div>
          </div>
        );
      }

      case 'custom_block': {
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        return (
          <div className={`${alignClass} space-y-0.5`}>
            {block.customHeading && (
              <p className="font-bold">{block.customHeading}</p>
            )}
            {block.sampleContent && (
              <p className="whitespace-pre-wrap leading-relaxed">
                {block.sampleContent}
              </p>
            )}
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="bg-slate-200/70 dark:bg-slate-900 p-2.5 sm:p-3 rounded-lg border border-slate-300 dark:border-slate-700">
      <div
        className="finalized-template-preview-sheet bg-white text-black font-bengali-serif border border-slate-300 shadow-xs mx-auto w-full px-5 py-6 sm:px-6 sm:py-7 space-y-2.5"
        style={{ fontSize: '9.5pt', lineHeight: 1.45 }}
      >
        {enabledBlocks.map((block, idx) => {
          const baseContainerStyle = getBlockContainerStyle(block);
          const scaledFontSize = block.fontSizePt
            ? `${Math.max(7.5, Math.round(block.fontSizePt * 0.82 * 10) / 10)}pt`
            : undefined;
          const scaledMinHeight = block.minHeightPx
            ? `${Math.round(block.minHeightPx * 0.72)}px`
            : undefined;

          return (
            <div
              key={block.id}
              style={{
                ...baseContainerStyle,
                fontSize: scaledFontSize,
                minHeight: scaledMinHeight,
              }}
              className={
                showBlockLabels
                  ? 'p-1.5 border border-dashed border-emerald-400/80 rounded bg-emerald-50/20 space-y-0.5'
                  : ''
              }
            >
              {showBlockLabels && (
                <span className="text-[9px] font-sans font-bold text-emerald-700 block text-left">
                  [{toBengaliDigits(idx + 1)}. {block.labelBn}]
                </span>
              )}
              {renderFinalizedBlockContent(block)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
