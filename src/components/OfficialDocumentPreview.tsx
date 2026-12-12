import React, { useMemo, useState } from 'react';
import {
  Move,
  Lock,
  ArrowUp,
  ArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  ArrowLeftRight,
  GripVertical,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  GeneratedDocumentData,
  AppSettings,
  TemplateSectionBlock,
  BlockHorizontalPosition,
} from '../types';
import {
  getCompositeFontFamily,
  resolveDocumentFonts,
  toBengaliDigits,
} from '../constants';
import {
  getBlockContainerStyle,
  getCenteredTitleForLayout,
  getEffectiveTemplateBlocks,
  getRenderableHeaderAddressLines,
} from '../utils/templateLayoutUtils';
import { normalizeSignatureImageFile } from '../utils/imageUtils';
import { deepNormalizeNFC } from '../utils/unicodeUtils';

interface OfficialDocumentPreviewProps {
  docData: GeneratedDocumentData;
  settings: AppSettings;
  editable?: boolean;
  fullInlineEdit?: boolean;
  sheetId?: string;
  onUpdateField?: (field: keyof GeneratedDocumentData, value: any) => void;
  onUpdateParagraph?: (index: number, newText: string) => void;
  onUpdateBlockLayout?: (nextBlocks: TemplateSectionBlock[]) => void;
  onUpdateDocument?: (
    updater: (prev: GeneratedDocumentData) => GeneratedDocumentData
  ) => void;
}

function getAlignmentWrapperClass(pos: BlockHorizontalPosition): string {
  switch (pos) {
    case 'center':
      return 'text-center flex flex-col items-center';
    case 'right':
      return 'text-right flex flex-col items-end';
    case 'left':
      return 'text-left flex flex-col items-start';
    case 'full':
    case 'split':
    default:
      return 'w-full';
  }
}

export const OfficialDocumentPreview: React.FC<OfficialDocumentPreviewProps> = ({
  docData: rawDocData,
  settings,
  editable = false,
  fullInlineEdit = false,
  sheetId = 'printable-official-document',
  onUpdateField,
  onUpdateParagraph,
  onUpdateBlockLayout,
  onUpdateDocument,
}) => {
  const [isArrangeMode, setIsArrangeMode] = useState<boolean>(false);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);

  const docData = useMemo(() => deepNormalizeNFC(rawDocData), [rawDocData]);
  const h = docData.header;
  const sig = docData.signature;
  const { banglaFont, englishFont } = resolveDocumentFonts(docData, settings);
  const compositeFontFamily = getCompositeFontFamily(banglaFont, englishFont);

  const canFullEdit = Boolean(editable && fullInlineEdit && onUpdateDocument);

  const effectiveBlocks = getEffectiveTemplateBlocks(docData.blockLayout, {
    layoutStyle: docData.layoutStyle,
    nameBn: docData.documentTypeName,
    requiresRecipient:
      docData.layoutStyle === 'official_letter' ||
      docData.layoutStyle === 'do_letter' ||
      docData.recipients.length > 0,
    requiresSubject: docData.layoutStyle !== 'notification',
    requiresReference: Boolean(docData.reference),
    requiresSalutation:
      docData.layoutStyle === 'official_letter' ||
      docData.layoutStyle === 'do_letter' ||
      Boolean(docData.salutation),
    defaultSalutation: docData.salutation,
    defaultClosing: docData.closing,
    defaultDistributionHeading: docData.distributionHeading,
  });

  const emitUpdatedBlocks = (next: TemplateSectionBlock[]) => {
    const normalized = next.map((b, idx) => ({
      ...b,
      order: idx,
      offsetX: undefined,
      offsetY: undefined,
    }));
    if (onUpdateBlockLayout) {
      onUpdateBlockLayout(normalized);
    } else if (onUpdateDocument) {
      onUpdateDocument((prev) => ({ ...prev, blockLayout: normalized }));
    }
  };

  const updateBlock = (id: string, patch: Partial<TemplateSectionBlock>) => {
    emitUpdatedBlocks(
      effectiveBlocks.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  const moveBlockOrder = (blockId: string, direction: 'up' | 'down') => {
    const enabledList = effectiveBlocks.filter((b) => b.enabled);
    const idx = enabledList.findIndex((b) => b.id === blockId);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || targetIdx < 0 || targetIdx >= enabledList.length) return;

    const idA = enabledList[idx].id;
    const idB = enabledList[targetIdx].id;
    const fullList = [...effectiveBlocks];
    const fullA = fullList.findIndex((b) => b.id === idA);
    const fullB = fullList.findIndex((b) => b.id === idB);
    if (fullA === -1 || fullB === -1) return;

    const temp = fullList[fullA];
    fullList[fullA] = fullList[fullB];
    fullList[fullB] = temp;
    emitUpdatedBlocks(fullList);
  };

  const handleDropBlock = (targetId: string) => {
    if (!isArrangeMode || !draggedBlockId || draggedBlockId === targetId) {
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      return;
    }
    const fromIdx = effectiveBlocks.findIndex((b) => b.id === draggedBlockId);
    const toIdx = effectiveBlocks.findIndex((b) => b.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const updated = [...effectiveBlocks];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    emitUpdatedBlocks(updated);
    setDraggedBlockId(null);
    setDragOverBlockId(null);
  };

  const updateHeaderField = (
    field: keyof GeneratedDocumentData['header'],
    val: string
  ) => {
    if (!onUpdateDocument) return;
    onUpdateDocument((prev) => ({
      ...prev,
      header: { ...prev.header, [field]: val },
    }));
  };

  const updateSignatureField = (
    field: keyof GeneratedDocumentData['signature'],
    val: string
  ) => {
    if (!onUpdateDocument) return;
    onUpdateDocument((prev) => ({
      ...prev,
      signature: { ...prev.signature, [field]: val },
    }));
  };

  const updateField = (field: keyof GeneratedDocumentData, val: any) => {
    if (onUpdateField) {
      onUpdateField(field, val);
    } else if (onUpdateDocument) {
      onUpdateDocument((prev) => ({ ...prev, [field]: val }));
    }
  };

  const updateParagraph = (index: number, newText: string) => {
    if (onUpdateParagraph) {
      onUpdateParagraph(index, newText);
    } else if (onUpdateDocument) {
      onUpdateDocument((prev) => {
        const copy = [...prev.mainBody];
        copy[index] = newText;
        return { ...prev, mainBody: copy };
      });
    }
  };

  const renderInnerSectionContent = (block: TemplateSectionBlock) => {
    const isNarrow =
      block.widthPercent !== undefined && block.widthPercent < 90;

    switch (block.type) {
      case 'header': {
        const addressLines = getRenderableHeaderAddressLines(h.officeAddress);

        if (
          block.position === 'split' ||
          (docData.layoutStyle === 'do_letter' && !docData.blockLayout)
        ) {
          const leftSide = (
            <div className="text-left flex-1 min-w-0">
              {h.logoDataUrl && (
                <img
                  src={h.logoDataUrl}
                  alt="সরকারি লোগো"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 object-contain mb-1"
                />
              )}
              {canFullEdit ? (
                <div className="space-y-0.5">
                  <input
                    type="text"
                    value={h.countryName}
                    onChange={(e) =>
                      updateHeaderField('countryName', e.target.value)
                    }
                    placeholder="গণপ্রজাতন্ত্রী বাংলাদেশ সরকার"
                    className="font-bold w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  {(h.ministry || canFullEdit) && (
                    <input
                      type="text"
                      value={h.ministry}
                      onChange={(e) =>
                        updateHeaderField('ministry', e.target.value)
                      }
                      placeholder="মন্ত্রণালয় (ঐচ্ছিক)"
                      className="w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                    />
                  )}
                  <input
                    type="text"
                    value={h.officeName}
                    onChange={(e) =>
                      updateHeaderField('officeName', e.target.value)
                    }
                    placeholder="কার্যালয়ের নাম"
                    className="font-semibold w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  <textarea
                    rows={Math.max(1, addressLines.length)}
                    value={addressLines.join('\n')}
                    onChange={(e) =>
                      updateHeaderField('officeAddress', e.target.value)
                    }
                    placeholder="কার্যালয়ের ঠিকানা"
                    className="w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent resize-none leading-snug"
                  />
                </div>
              ) : (
                <>
                  <p className="font-bold">{h.countryName}</p>
                  {h.ministry && <p>{h.ministry}</p>}
                  {h.officeName && (
                    <p className="font-semibold">{h.officeName}</p>
                  )}
                  {addressLines.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </>
              )}
            </div>
          );

          const rightSide = (
            <div className="text-right flex-1 min-w-0">
              {canFullEdit ? (
                <div className="space-y-0.5">
                  <input
                    type="text"
                    value={sig.name}
                    onChange={(e) =>
                      updateSignatureField('name', e.target.value)
                    }
                    placeholder="স্বাক্ষরকারীর নাম"
                    className="font-bold text-right w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  <input
                    type="text"
                    value={sig.designation}
                    onChange={(e) =>
                      updateSignatureField('designation', e.target.value)
                    }
                    placeholder="পদবি"
                    className="text-right w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  {sig.phone && (
                    <input
                      type="text"
                      value={sig.phone}
                      onChange={(e) =>
                        updateSignatureField('phone', e.target.value)
                      }
                      className="text-sm text-right w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                    />
                  )}
                  {sig.email && (
                    <input
                      type="text"
                      value={sig.email}
                      onChange={(e) =>
                        updateSignatureField('email', e.target.value)
                      }
                      className="text-sm text-right w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                    />
                  )}
                </div>
              ) : (
                <>
                  {sig.name && <p className="font-bold">{sig.name}</p>}
                  {sig.designation && <p>{sig.designation}</p>}
                  {sig.phone && <p className="text-sm">ফোন: {sig.phone}</p>}
                  {sig.email && <p className="text-sm">ইমেইল: {sig.email}</p>}
                </>
              )}
            </div>
          );

          return (
            <div className="flex justify-between items-start gap-4 mb-5 pb-2 border-b border-slate-300">
              {block.swapSplitSides ? (
                <>
                  {rightSide}
                  {leftSide}
                </>
              ) : (
                <>
                  {leftSide}
                  {rightSide}
                </>
              )}
            </div>
          );
        }

        const alignText =
          block.position === 'left'
            ? 'text-left'
            : block.position === 'right'
            ? 'text-right'
            : 'text-center';
        const logoJustify =
          block.position === 'left'
            ? 'justify-start'
            : block.position === 'right'
            ? 'justify-end'
            : 'justify-center';

        return (
          <div className={`${alignText} mb-5 leading-snug`}>
            {h.logoDataUrl && (
              <div className={`flex ${logoJustify} mb-2`}>
                <img
                  src={h.logoDataUrl}
                  alt="অফিস লোগো"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 object-contain"
                />
              </div>
            )}
            {canFullEdit ? (
              <div className="space-y-0.5">
                {h.countryName !== undefined && (
                  <input
                    type="text"
                    value={h.countryName}
                    onChange={(e) =>
                      updateHeaderField('countryName', e.target.value)
                    }
                    placeholder="গণপ্রজাতন্ত্রী বাংলাদেশ সরকার"
                    className={`font-bold text-[1.12em] w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignText}`}
                  />
                )}
                {h.ministry && (
                  <input
                    type="text"
                    value={h.ministry}
                    onChange={(e) =>
                      updateHeaderField('ministry', e.target.value)
                    }
                    className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignText}`}
                  />
                )}
                {h.division && (
                  <input
                    type="text"
                    value={h.division}
                    onChange={(e) =>
                      updateHeaderField('division', e.target.value)
                    }
                    className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignText}`}
                  />
                )}
                {h.directorate && (
                  <input
                    type="text"
                    value={h.directorate}
                    onChange={(e) =>
                      updateHeaderField('directorate', e.target.value)
                    }
                    className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignText}`}
                  />
                )}
                {h.department && (
                  <input
                    type="text"
                    value={h.department}
                    onChange={(e) =>
                      updateHeaderField('department', e.target.value)
                    }
                    className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignText}`}
                  />
                )}
                {h.officeName && (
                  <input
                    type="text"
                    value={h.officeName}
                    onChange={(e) =>
                      updateHeaderField('officeName', e.target.value)
                    }
                    className={`font-semibold text-[1.04em] w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignText}`}
                  />
                )}
                {(addressLines.length > 0 || h.officeAddress) && (
                  <textarea
                    rows={Math.max(1, addressLines.length)}
                    value={addressLines.join('\n')}
                    onChange={(e) =>
                      updateHeaderField('officeAddress', e.target.value)
                    }
                    placeholder="কার্যালয়ের ঠিকানা"
                    className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent resize-none leading-snug ${alignText}`}
                  />
                )}
                {h.website && (
                  <input
                    type="text"
                    value={h.website}
                    onChange={(e) =>
                      updateHeaderField('website', e.target.value)
                    }
                    className={`text-[0.88em] w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignText}`}
                  />
                )}
              </div>
            ) : (
              <>
                {h.countryName && (
                  <p className="font-bold text-[1.12em]">{h.countryName}</p>
                )}
                {h.ministry && <p>{h.ministry}</p>}
                {h.division && <p>{h.division}</p>}
                {h.directorate && <p>{h.directorate}</p>}
                {h.department && <p>{h.department}</p>}
                {h.officeName && (
                  <p className="font-semibold text-[1.04em]">{h.officeName}</p>
                )}
                {addressLines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
                {h.website && <p className="text-[0.88em]">{h.website}</p>}
              </>
            )}
          </div>
        );
      }

      case 'memo_date': {
        if (
          !docData.memoNumber &&
          !docData.dateBn &&
          !docData.dateEn &&
          !editable
        ) {
          return null;
        }
        const memoPrefixLabel =
          block.customHeading ||
          (docData.layoutStyle === 'do_letter'
            ? 'আধা-সরকারি পত্র নং: '
            : 'স্মারক নং: ');

        const memoElement = (
          <div className="inline-flex items-baseline flex-wrap gap-1">
            {canFullEdit ? (
              <input
                type="text"
                value={memoPrefixLabel}
                onChange={(e) =>
                  updateBlock(block.id, { customHeading: e.target.value })
                }
                className="w-28 border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
              />
            ) : (
              <span>{memoPrefixLabel}</span>
            )}
            {editable && (onUpdateField || onUpdateDocument) ? (
              <input
                type="text"
                value={docData.memoNumber}
                onChange={(e) => updateField('memoNumber', e.target.value)}
                placeholder="স্মারক নম্বর লিখুন"
                className="border-b border-dashed border-slate-400 focus:border-emerald-700 focus:outline-none px-1 bg-transparent min-w-[140px]"
              />
            ) : (
              <span>{docData.memoNumber}</span>
            )}
          </div>
        );

        const dateElement = (
          <div>
            {canFullEdit ? (
              <div className="inline-flex items-center">
                <span className="mr-2">তারিখ:</span>
                <div className="text-center">
                  <div className="border-b border-black pb-0.5">
                    <input
                      type="text"
                      value={docData.dateBn}
                      onChange={(e) => updateField('dateBn', e.target.value)}
                      placeholder="বাংলা তারিখ"
                      className="text-center w-44 bg-transparent focus:outline-none focus:bg-emerald-50/40"
                    />
                  </div>
                  <div className="pt-0.5">
                    <input
                      type="text"
                      value={docData.dateEn}
                      onChange={(e) => updateField('dateEn', e.target.value)}
                      placeholder="ইংরেজি তারিখ"
                      className="text-center w-44 bg-transparent focus:outline-none focus:bg-emerald-50/40"
                    />
                  </div>
                </div>
              </div>
            ) : docData.dateBn && docData.dateEn ? (
              <div className="inline-flex items-center">
                <span className="mr-2">তারিখ:</span>
                <div className="text-center">
                  <div className="border-b border-black pb-0.5">
                    {docData.dateBn}
                  </div>
                  <div className="pt-0.5">{docData.dateEn}</div>
                </div>
              </div>
            ) : (
              <div>
                <span>তারিখ: {docData.dateBn || docData.dateEn}</span>
              </div>
            )}
          </div>
        );

        if (block.position === 'split') {
          return (
            <div className="flex justify-between items-start mb-5 gap-4 flex-wrap">
              {block.swapSplitSides ? (
                <>
                  <div className="text-left">{dateElement}</div>
                  <div className="text-right">{memoElement}</div>
                </>
              ) : (
                <>
                  <div className="text-left">{memoElement}</div>
                  <div className="text-right">{dateElement}</div>
                </>
              )}
            </div>
          );
        }

        return (
          <div
            className={`mb-5 space-y-1 ${getAlignmentWrapperClass(
              block.position
            )}`}
          >
            {memoElement}
            {dateElement}
          </div>
        );
      }

      case 'document_title': {
        const headingText =
          block.customHeading !== undefined
            ? block.customHeading
            : getCenteredTitleForLayout(
                docData.layoutStyle,
                docData.documentTypeName
              );
        if (!headingText && !canFullEdit) return null;
        const alignClass =
          block.position === 'left'
            ? 'text-left'
            : block.position === 'right'
            ? 'text-right'
            : 'text-center';
        return (
          <div className={`my-5 ${alignClass}`}>
            {canFullEdit ? (
              <input
                type="text"
                value={headingText}
                onChange={(e) =>
                  updateBlock(block.id, { customHeading: e.target.value })
                }
                placeholder="পত্রের শিরোনাম"
                className={`font-bold text-[1.15em] underline underline-offset-4 w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
              />
            ) : (
              <h2 className="font-bold text-[1.15em] underline underline-offset-4">
                {headingText}
              </h2>
            )}
          </div>
        );
      }

      case 'recipient': {
        if (docData.recipients.length === 0 && !isArrangeMode) {
          return null;
        }
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        const headingLabel =
          block.customHeading !== undefined
            ? block.customHeading
            : docData.layoutStyle === 'do_letter'
            ? ''
            : 'প্রাপক:';
        return (
          <div className={`mb-5 ${alignClass}`}>
            {canFullEdit ? (
              <input
                type="text"
                value={headingLabel}
                onChange={(e) =>
                  updateBlock(block.id, { customHeading: e.target.value })
                }
                placeholder="প্রাপক: / বরাবর,"
                className={`font-semibold mb-1 border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
              />
            ) : (
              headingLabel && <p className="font-semibold mb-1">{headingLabel}</p>
            )}
            {docData.recipients.length === 0 ? (
              <p className="text-slate-400 italic text-xs">[প্রাপকের তথ্য]</p>
            ) : (
              <div className="space-y-3">
                {docData.recipients.map((rec, rIdx) => (
                  <div key={rec.id || rIdx} className="leading-snug">
                    {canFullEdit && onUpdateDocument ? (
                      <div className="space-y-0.5">
                        {rec.name !== undefined && (rec.name || !rec.designation) && (
                          <input
                            type="text"
                            value={rec.name}
                            onChange={(e) =>
                              onUpdateDocument((prev) => ({
                                ...prev,
                                recipients: prev.recipients.map((r, i) =>
                                  i === rIdx ? { ...r, name: e.target.value } : r
                                ),
                              }))
                            }
                            placeholder="প্রাপকের নাম (ঐচ্ছিক)"
                            className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${
                              docData.layoutStyle === 'do_letter'
                                ? 'font-bold'
                                : ''
                            } ${alignClass}`}
                          />
                        )}
                        <input
                          type="text"
                          value={rec.designation}
                          onChange={(e) =>
                            onUpdateDocument((prev) => ({
                              ...prev,
                              recipients: prev.recipients.map((r, i) =>
                                i === rIdx
                                  ? { ...r, designation: e.target.value }
                                  : r
                              ),
                            }))
                          }
                          placeholder="প্রাপকের পদবি"
                          className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
                        />
                        <input
                          type="text"
                          value={rec.office}
                          onChange={(e) =>
                            onUpdateDocument((prev) => ({
                              ...prev,
                              recipients: prev.recipients.map((r, i) =>
                                i === rIdx
                                  ? { ...r, office: e.target.value }
                                  : r
                              ),
                            }))
                          }
                          placeholder="কার্যালয় / দপ্তর"
                          className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
                        />
                        {(rec.address || canFullEdit) && (
                          <input
                            type="text"
                            value={rec.address}
                            onChange={(e) =>
                              onUpdateDocument((prev) => ({
                                ...prev,
                                recipients: prev.recipients.map((r, i) =>
                                  i === rIdx
                                    ? { ...r, address: e.target.value }
                                    : r
                                ),
                              }))
                            }
                            placeholder="ঠিকানা"
                            className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
                          />
                        )}
                        {rec.additionalDetails && (
                          <input
                            type="text"
                            value={rec.additionalDetails}
                            onChange={(e) =>
                              onUpdateDocument((prev) => ({
                                ...prev,
                                recipients: prev.recipients.map((r, i) =>
                                  i === rIdx
                                    ? {
                                        ...r,
                                        additionalDetails: e.target.value,
                                      }
                                    : r
                                ),
                              }))
                            }
                            className={`w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
                          />
                        )}
                      </div>
                    ) : (
                      <>
                        {rec.name && (
                          <p
                            className={
                              docData.layoutStyle === 'do_letter'
                                ? 'font-bold'
                                : ''
                            }
                          >
                            {rec.name}
                          </p>
                        )}
                        {rec.designation && <p>{rec.designation}</p>}
                        {rec.office && <p>{rec.office}</p>}
                        {rec.address && <p>{rec.address}</p>}
                        {rec.additionalDetails && (
                          <p>{rec.additionalDetails}</p>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case 'subject': {
        if (!docData.subject && !editable) return null;
        const justifyClass =
          block.position === 'center'
            ? 'justify-center text-center'
            : block.position === 'right'
            ? 'justify-end text-right'
            : 'justify-start text-left';
        return (
          <div className={`mb-3 flex items-baseline gap-1.5 ${justifyClass}`}>
            {canFullEdit ? (
              <input
                type="text"
                value={block.customHeading || 'বিষয়:'}
                onChange={(e) =>
                  updateBlock(block.id, { customHeading: e.target.value })
                }
                className="font-bold w-16 shrink-0 border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
              />
            ) : (
              <span className="font-bold shrink-0">
                {block.customHeading || 'বিষয়:'}
              </span>
            )}
            {editable && (onUpdateField || onUpdateDocument) ? (
              <input
                type="text"
                value={docData.subject}
                onChange={(e) => updateField('subject', e.target.value)}
                className="font-bold w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
              />
            ) : (
              <span className="font-bold">{docData.subject}</span>
            )}
          </div>
        );
      }

      case 'reference': {
        if (!docData.reference && !editable) return null;
        const justifyClass =
          block.position === 'center'
            ? 'justify-center text-center'
            : block.position === 'right'
            ? 'justify-end text-right'
            : 'justify-start text-left';
        return (
          <div className={`mb-4 flex items-baseline gap-1.5 ${justifyClass}`}>
            {canFullEdit ? (
              <input
                type="text"
                value={block.customHeading || 'সূত্র:'}
                onChange={(e) =>
                  updateBlock(block.id, { customHeading: e.target.value })
                }
                className="font-bold w-14 shrink-0 border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
              />
            ) : (
              <span className="font-bold shrink-0">
                {block.customHeading || 'সূত্র:'}
              </span>
            )}
            {editable && (onUpdateField || onUpdateDocument) ? (
              <input
                type="text"
                value={docData.reference}
                onChange={(e) => updateField('reference', e.target.value)}
                className="w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
              />
            ) : (
              <span>{docData.reference}</span>
            )}
          </div>
        );
      }

      case 'salutation': {
        const salText = docData.salutation || block.sampleContent;
        if (!salText && !canFullEdit) return null;
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        return (
          <div className={`mb-3 ${alignClass}`}>
            {canFullEdit ? (
              <input
                type="text"
                value={docData.salutation}
                onChange={(e) => updateField('salutation', e.target.value)}
                placeholder="সম্বোধন (যেমন: মহোদয়,)"
                className={`border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
              />
            ) : (
              <p>{salText}</p>
            )}
          </div>
        );
      }

      case 'main_body': {
        const textAlignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : block.position === 'left'
            ? 'text-left'
            : 'text-justify';
        return (
          <div className={`space-y-3.5 ${textAlignClass} mb-6`}>
            {docData.mainBody.length === 0 ? (
              <p className="text-slate-400 italic">
                [পত্রের মূল অনুচ্ছেদ এখানে প্রদর্শিত হবে। বাম পাশের ফর্ম পূরণ করে
                এআই দিয়ে পত্র তৈরি করুন অথবা সরাসরি অনুচ্ছেদ যোগ করুন।]
              </p>
            ) : (
              docData.mainBody.map((para, idx) => {
                const prefix =
                  docData.mainBody.length > 1 &&
                  idx > 0 &&
                  docData.layoutStyle === 'official_letter'
                    ? `${toBengaliDigits(idx + 1)}। `
                    : '';

                return (
                  <div key={idx} className="leading-relaxed group/para relative">
                    {editable && (onUpdateParagraph || onUpdateDocument) ? (
                      <div className="flex items-start gap-1">
                        {prefix && (
                          <span className="pt-1.5 font-medium shrink-0">
                            {prefix}
                          </span>
                        )}
                        <textarea
                          rows={Math.max(2, Math.ceil((para.length || 1) / 75))}
                          value={para}
                          onChange={(e) => updateParagraph(idx, e.target.value)}
                          className={`w-full p-1.5 border border-dashed border-slate-300 rounded focus:border-emerald-700 focus:outline-none bg-transparent ${textAlignClass}`}
                        />
                        {canFullEdit && onUpdateDocument && docData.mainBody.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDocument((prev) => ({
                                ...prev,
                                mainBody: prev.mainBody.filter(
                                  (_, pIdx) => pIdx !== idx
                                ),
                              }))
                            }
                            title="অনুচ্ছেদ মুছুন"
                            className="no-print p-1 mt-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <p
                        className={
                          block.position === 'center' ? '' : 'indent-6'
                        }
                      >
                        {prefix}
                        {para}
                      </p>
                    )}
                  </div>
                );
              })
            )}
            {canFullEdit && onUpdateDocument && (
              <div className="no-print pt-1 text-left">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDocument((prev) => ({
                      ...prev,
                      mainBody: [...prev.mainBody, ''],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-sans font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>নতুন অনুচ্ছেদ যোগ করুন</span>
                </button>
              </div>
            )}
          </div>
        );
      }

      case 'attachments': {
        if (
          (!docData.attachments || docData.attachments.length === 0) &&
          !isArrangeMode
        ) {
          return null;
        }
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        return (
          <div className={`mb-6 ${alignClass}`}>
            {canFullEdit ? (
              <input
                type="text"
                value={block.customHeading || 'সংযুক্তি:'}
                onChange={(e) =>
                  updateBlock(block.id, { customHeading: e.target.value })
                }
                className={`font-bold mb-1 border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
              />
            ) : (
              <p className="font-bold mb-1">
                {block.customHeading || 'সংযুক্তি:'}
              </p>
            )}
            {docData.attachments && docData.attachments.length > 0 ? (
              <ol className="list-none space-y-0.5 pl-2">
                {docData.attachments.map((att, idx) => (
                  <li key={idx} className="flex items-center gap-1.5">
                    <span>{toBengaliDigits(idx + 1)}.</span>
                    {canFullEdit && onUpdateDocument ? (
                      <>
                        <input
                          type="text"
                          value={att}
                          onChange={(e) =>
                            onUpdateDocument((prev) => ({
                              ...prev,
                              attachments: prev.attachments.map((a, i) =>
                                i === idx ? e.target.value : a
                              ),
                            }))
                          }
                          className="flex-1 border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDocument((prev) => ({
                              ...prev,
                              attachments: prev.attachments.filter(
                                (_, i) => i !== idx
                              ),
                            }))
                          }
                          className="no-print text-slate-400 hover:text-red-600 cursor-pointer"
                          title="মুছুন"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <span>{att}</span>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-slate-400 italic">[সংযুক্তি তালিকা]</p>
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
        const showSignatureImage = Boolean(
          sig.signatureImageDataUrl && sig.authorizeSignatureImage !== false
        );

        const handleInlineSignatureUpload = async (
          e: React.ChangeEvent<HTMLInputElement>
        ) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file || !onUpdateDocument) return;
          const normalized = await normalizeSignatureImageFile(file);
          onUpdateDocument((prev) => ({
            ...prev,
            signature: {
              ...prev.signature,
              signatureImageDataUrl: normalized,
              authorizeSignatureImage: true,
            },
          }));
        };

        return (
          <div className={`flex ${flexJustify} mt-10 mb-6`}>
            <div
              className={`${
                isNarrow ? 'w-full' : 'w-64'
              } text-center leading-snug`}
            >
              {canFullEdit ? (
                <input
                  type="text"
                  value={docData.closing}
                  onChange={(e) => updateField('closing', e.target.value)}
                  placeholder="সমাপনী (যেমন: আপনার অনুগত,)"
                  className={`${
                    showSignatureImage ? 'mb-2' : 'mb-8'
                  } w-full text-center border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent`}
                />
              ) : (
                <>
                  {docData.closing && (
                    <p className={showSignatureImage ? 'mb-2' : 'mb-8'}>
                      {docData.closing}
                    </p>
                  )}
                  {!docData.closing && !showSignatureImage && (
                    <div className="h-8" />
                  )}
                </>
              )}

              {showSignatureImage && (
                <div className="flex flex-col items-center justify-center mb-1">
                  <img
                    src={sig.signatureImageDataUrl}
                    alt="হাতে লেখা স্বাক্ষর"
                    referrerPolicy="no-referrer"
                    className="h-12 max-w-[160px] object-contain mx-auto"
                  />
                </div>
              )}

              {canFullEdit && onUpdateDocument && (
                <div className="no-print flex items-center justify-center gap-2 mb-1.5 font-sans text-[10.5px]">
                  <label className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 hover:bg-emerald-50 text-slate-700 border border-slate-300 rounded cursor-pointer">
                    <Upload className="w-3 h-3 text-emerald-700" />
                    <span>
                      {sig.signatureImageDataUrl
                        ? 'স্বাক্ষরের ছবি বদলান'
                        : 'হাতে লেখা স্বাক্ষর দিন'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleInlineSignatureUpload}
                      className="hidden"
                    />
                  </label>
                  {sig.signatureImageDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDocument((prev) => ({
                          ...prev,
                          signature: {
                            ...prev.signature,
                            signatureImageDataUrl: '',
                            authorizeSignatureImage: false,
                          },
                        }))
                      }
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-red-600 hover:bg-red-50 border border-red-200 rounded cursor-pointer"
                      title="স্বাক্ষরের ছবি মুছুন"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {canFullEdit ? (
                <div className="space-y-0.5">
                  <input
                    type="text"
                    value={sig.name}
                    onChange={(e) =>
                      updateSignatureField('name', e.target.value)
                    }
                    placeholder="স্বাক্ষরকারীর নাম"
                    className="font-bold text-center w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  <input
                    type="text"
                    value={sig.designation}
                    onChange={(e) =>
                      updateSignatureField('designation', e.target.value)
                    }
                    placeholder="পদবি"
                    className="text-center w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  <input
                    type="text"
                    value={sig.office}
                    onChange={(e) =>
                      updateSignatureField('office', e.target.value)
                    }
                    placeholder="কার্যালয়"
                    className="text-center w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  {sig.phone && (
                    <div className="flex items-center justify-center gap-1 text-[0.9em]">
                      <span>ফোন:</span>
                      <input
                        type="text"
                        value={sig.phone}
                        onChange={(e) =>
                          updateSignatureField('phone', e.target.value)
                        }
                        className="text-center w-32 border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                      />
                    </div>
                  )}
                  {sig.email && (
                    <div className="flex items-center justify-center gap-1 text-[0.9em]">
                      <span>ইমেইল:</span>
                      <input
                        type="text"
                        value={sig.email}
                        onChange={(e) =>
                          updateSignatureField('email', e.target.value)
                        }
                        className="text-center w-40 border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {sig.name && <p className="font-bold">({sig.name})</p>}
                  {sig.designation && <p>{sig.designation}</p>}
                  {sig.office && <p>{sig.office}</p>}
                  {sig.phone && (
                    <p className="text-[0.9em]">ফোন: {sig.phone}</p>
                  )}
                  {sig.email && (
                    <p className="text-[0.9em]">ইমেইল: {sig.email}</p>
                  )}
                </>
              )}
            </div>
          </div>
        );
      }

      case 'distribution': {
        if (
          (!docData.distribution || docData.distribution.length === 0) &&
          !isArrangeMode
        ) {
          return null;
        }
        const sfDist = block.sampleFields || {};
        const templateDistMemo = sfDist.distMemoText;
        const customMemoLabelMatch = templateDistMemo?.match(/^([^:]+:\s*)/);
        const memoLabelPrefix = customMemoLabelMatch
          ? customMemoLabelMatch[1]
          : 'স্মারক নং: ';
        const defaultDistMemo = docData.memoNumber
          ? `${memoLabelPrefix}${docData.memoNumber}/১(${toBengaliDigits(
              docData.distribution.length || 1
            )})`
          : templateDistMemo || '';
        const distMemoDisplay =
          docData.distributionMemoText !== undefined
            ? docData.distributionMemoText
            : defaultDistMemo;

        const templateDistDate = sfDist.distDateText;
        const customDateLabelMatch = templateDistDate?.match(/^([^:]+:\s*)/);
        const dateLabelPrefix = customDateLabelMatch
          ? customDateLabelMatch[1]
          : 'তারিখ: ';
        const defaultDistDate =
          docData.dateEn || docData.dateBn
            ? `${dateLabelPrefix}${docData.dateEn || docData.dateBn}`
            : templateDistDate || '';
        const distDateDisplay =
          docData.distributionDateText !== undefined
            ? docData.distributionDateText
            : defaultDistDate;

        return (
          <div className="mt-6 pt-3">
            {(distMemoDisplay || distDateDisplay || canFullEdit) && (
              <div className="flex justify-between items-start mb-3 flex-wrap gap-2">
                <div className="flex-1 min-w-[220px]">
                  {canFullEdit ? (
                    <input
                      type="text"
                      value={distMemoDisplay}
                      onChange={(e) =>
                        updateField('distributionMemoText', e.target.value)
                      }
                      placeholder="স্মারক নং: .../১(...)"
                      className="w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
                    />
                  ) : (
                    distMemoDisplay && <span>{distMemoDisplay}</span>
                  )}
                </div>
                <div className="text-right min-w-[180px]">
                  {canFullEdit ? (
                    <input
                      type="text"
                      value={distDateDisplay}
                      onChange={(e) =>
                        updateField('distributionDateText', e.target.value)
                      }
                      placeholder="তারিখ: ..."
                      className="w-full text-right border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
                    />
                  ) : (
                    distDateDisplay && <span>{distDateDisplay}</span>
                  )}
                </div>
              </div>
            )}

            {canFullEdit ? (
              <input
                type="text"
                value={
                  docData.distributionHeading ||
                  block.customHeading ||
                  'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো:'
                }
                onChange={(e) =>
                  updateField('distributionHeading', e.target.value)
                }
                className="font-bold mb-1.5 w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent"
              />
            ) : (
              <p className="font-bold mb-1.5">
                {docData.distributionHeading ||
                  block.customHeading ||
                  'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো:'}
              </p>
            )}

            {docData.distribution && docData.distribution.length > 0 ? (
              <ol className="list-none space-y-1">
                {docData.distribution.map((item, idx) => (
                  <li key={item.id || idx} className="flex items-center gap-1.5">
                    <span>{toBengaliDigits(idx + 1)}।</span>
                    {canFullEdit && onUpdateDocument ? (
                      <>
                        <input
                          type="text"
                          value={item.recipientText}
                          onChange={(e) =>
                            onUpdateDocument((prev) => ({
                              ...prev,
                              distribution: prev.distribution.map((d, i) =>
                                i === idx
                                  ? { ...d, recipientText: e.target.value }
                                  : d
                              ),
                            }))
                          }
                          className="flex-1 border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                        />
                        <input
                          type="text"
                          value={item.actionNote}
                          onChange={(e) =>
                            onUpdateDocument((prev) => ({
                              ...prev,
                              distribution: prev.distribution.map((d, i) =>
                                i === idx
                                  ? { ...d, actionNote: e.target.value }
                                  : d
                              ),
                            }))
                          }
                          placeholder="নোট"
                          className="w-36 border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent text-[0.92em]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDocument((prev) => ({
                              ...prev,
                              distribution: prev.distribution.filter(
                                (_, i) => i !== idx
                              ),
                            }))
                          }
                          className="no-print text-slate-400 hover:text-red-600 cursor-pointer"
                          title="মুছুন"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <span>
                        {item.recipientText}
                        {item.actionNote ? ` — (${item.actionNote})` : ''}।
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-slate-400 italic">
                [অনুলিপি ও বিতরণ তালিকা]
              </p>
            )}
          </div>
        );
      }

      case 'cc_signature': {
        if (
          ((!docData.distribution || docData.distribution.length === 0) &&
            !isArrangeMode) ||
          !sig.designation
        ) {
          return null;
        }
        const flexJustify =
          block.position === 'left'
            ? 'justify-start'
            : block.position === 'center'
            ? 'justify-center'
            : 'justify-end';
        return (
          <div className={`flex ${flexJustify} mt-8 mb-4`}>
            <div
              className={`${
                isNarrow ? 'w-full' : 'w-60'
              } text-center leading-snug`}
            >
              {canFullEdit ? (
                <div className="space-y-0.5">
                  <input
                    type="text"
                    value={sig.name}
                    onChange={(e) =>
                      updateSignatureField('name', e.target.value)
                    }
                    placeholder="স্বাক্ষরকারীর নাম"
                    className="font-bold text-center w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  <input
                    type="text"
                    value={sig.designation}
                    onChange={(e) =>
                      updateSignatureField('designation', e.target.value)
                    }
                    placeholder="পদবি"
                    className="text-center w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                  />
                  {sig.office && (
                    <input
                      type="text"
                      value={sig.office}
                      onChange={(e) =>
                        updateSignatureField('office', e.target.value)
                      }
                      placeholder="কার্যালয়"
                      className="text-center w-full border-b border-dashed border-slate-200 focus:border-emerald-700 focus:outline-none bg-transparent"
                    />
                  )}
                </div>
              ) : (
                <>
                  {sig.name && <p className="font-bold">({sig.name})</p>}
                  <p>{sig.designation}</p>
                  {sig.office && <p>{sig.office}</p>}
                </>
              )}
            </div>
          </div>
        );
      }

      case 'custom_block': {
        if (!block.customHeading && !block.sampleContent && !canFullEdit) {
          return null;
        }
        const alignClass =
          block.position === 'center'
            ? 'text-center'
            : block.position === 'right'
            ? 'text-right'
            : 'text-left';
        return (
          <div className={`my-4 ${alignClass}`}>
            {canFullEdit ? (
              <div className="space-y-1">
                <input
                  type="text"
                  value={block.customHeading || ''}
                  onChange={(e) =>
                    updateBlock(block.id, { customHeading: e.target.value })
                  }
                  placeholder="অংশের শিরোনাম"
                  className={`font-bold w-full border-b border-dashed border-slate-300 focus:border-emerald-700 focus:outline-none bg-transparent ${alignClass}`}
                />
                <textarea
                  rows={2}
                  value={block.sampleContent || ''}
                  onChange={(e) =>
                    updateBlock(block.id, { sampleContent: e.target.value })
                  }
                  placeholder="অংশের বিষয়বস্তু"
                  className={`w-full p-1 border border-dashed border-slate-300 rounded focus:border-emerald-700 focus:outline-none bg-transparent leading-relaxed ${alignClass}`}
                />
              </div>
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
    <div className="space-y-2">
      {editable && (onUpdateBlockLayout || onUpdateDocument) && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
          <span className="text-slate-600 dark:text-slate-300">
            {isArrangeMode
              ? 'যেকোনো অংশ টেনে বা ↑/↓ বাটন দিয়ে সাজিয়ে নিন, প্রস্থ ও ফন্ট আকার পরিবর্তন করুন।'
              : 'প্রয়োজনে সরাসরি প্রিভিউর লেখায় ক্লিক করে সম্পাদনা বা অংশগুলোর অবস্থান পরিবর্তন করতে পারেন।'}
          </span>
          <button
            type="button"
            onClick={() => setIsArrangeMode(!isArrangeMode)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              isArrangeMode
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-white dark:bg-slate-800 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50'
            }`}
          >
            {isArrangeMode ? (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>অবস্থান লক করুন</span>
              </>
            ) : (
              <>
                <Move className="w-3.5 h-3.5" />
                <span>অংশগুলো সরান ও সাজান</span>
              </>
            )}
          </button>
        </div>
      )}

      <div
        id={sheetId}
        className="a4-document-sheet text-black bg-white relative"
        style={{
          paddingTop: `${settings.marginTopMm || 20}mm`,
          paddingBottom: `${settings.marginBottomMm || 20}mm`,
          paddingLeft: `${settings.marginLeftMm || 25}mm`,
          paddingRight: `${settings.marginRightMm || 20}mm`,
          fontSize: `${settings.fontSizePt || 11.5}pt`,
          fontFamily: compositeFontFamily,
          textRendering: 'optimizeLegibility',
          fontFeatureSettings: '"kern" 1, "liga" 1, "calt" 1, "mark" 1, "mkmk" 1',
        }}
      >
        {effectiveBlocks.map((block) => {
          if (!block.enabled) return null;
          const innerNode = renderInnerSectionContent(block);
          if (!innerNode) return null;

          const containerStyle = getBlockContainerStyle(block);
          const isDragTarget = dragOverBlockId === block.id;
          const currentWidthPct = block.widthPercent ?? 100;
          const currentFontPt = block.fontSizePt ?? (settings.fontSizePt || 11.5);

          return (
            <div
              key={block.id}
              draggable={isArrangeMode}
              onDragStart={() => {
                if (isArrangeMode) setDraggedBlockId(block.id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (
                  isArrangeMode &&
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
              style={{ ...containerStyle, fontFamily: compositeFontFamily }}
              className={
                isArrangeMode
                  ? `rounded p-2 my-1 border transition-all ${
                      isDragTarget
                        ? 'border-2 border-emerald-600 bg-emerald-50/40'
                        : 'border-dashed border-slate-300 hover:border-emerald-600 bg-white'
                    }`
                  : ''
              }
            >
              {isArrangeMode && (
                <div className="no-print flex flex-wrap items-center justify-between gap-1 mb-1.5 pb-1 border-b border-slate-200 font-sans text-[10.5px]">
                  <div className="flex items-center gap-1">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab" />
                    <span className="font-bold text-slate-800">
                      {block.labelBn}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveBlockOrder(block.id, 'up')}
                      className="p-1 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                      title="উপরে সরান"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlockOrder(block.id, 'down')}
                      className="p-1 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                      title="নিচে সরান"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(block.id, { position: 'left' })
                      }
                      className={`p-1 rounded cursor-pointer ${
                        block.position === 'left'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                      title="বামে"
                    >
                      <AlignLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(block.id, { position: 'center' })
                      }
                      className={`p-1 rounded cursor-pointer ${
                        block.position === 'center'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                      title="মাঝখানে"
                    >
                      <AlignCenter className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(block.id, { position: 'right' })
                      }
                      className={`p-1 rounded cursor-pointer ${
                        block.position === 'right'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                      title="ডানে"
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
                        className={`p-1 rounded cursor-pointer ${
                          block.position === 'full'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                        title="জাস্টিফাই"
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
                          className={`p-1 rounded cursor-pointer ${
                            block.position === 'split'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                          title="বাম-ডান বিভক্ত"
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
                            className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-medium cursor-pointer"
                            title="বাম ও ডান অদলবদল করুন"
                          >
                            অদলবদল
                          </button>
                        )}
                      </>
                    )}

                    {/* Width & Font Size Controls for DOCX A4 Preview */}
                    <div className="inline-flex items-center gap-0.5 bg-slate-100 px-1 py-0.5 rounded text-[10px] text-slate-700">
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, {
                            widthPercent: Math.max(40, currentWidthPct - 10),
                          })
                        }
                        className="px-1 hover:bg-slate-200 rounded font-bold cursor-pointer"
                        title="প্রস্থ কমান"
                      >
                        -W
                      </button>
                      <span className="px-0.5 font-semibold">
                        {toBengaliDigits(currentWidthPct)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, {
                            widthPercent: Math.min(100, currentWidthPct + 10),
                          })
                        }
                        className="px-1 hover:bg-slate-200 rounded font-bold cursor-pointer"
                        title="প্রস্থ বাড়ান"
                      >
                        +W
                      </button>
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
                        title="ফন্ট বড় করুন"
                      >
                        A+
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {innerNode}
            </div>
          );
        })}
      </div>
    </div>
  );
};
