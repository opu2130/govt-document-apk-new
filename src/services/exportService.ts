import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  convertMillimetersToTwip,
  HeightRule,
  VerticalAlign,
  ImageRun,
  TableLayoutType,
} from 'docx';
import {
  GeneratedDocumentData,
  AppSettings,
  BlockHorizontalPosition,
  TemplateSectionBlock,
} from '../types';
import { resolveDocumentFonts, toBengaliDigits } from '../constants';
import {
  getCenteredTitleForLayout,
  getEffectiveTemplateBlocks,
  getRenderableHeaderAddressLines,
} from '../utils/templateLayoutUtils';
import { deepNormalizeNFC, normalizeBanglaNFC } from '../utils/unicodeUtils';
import { printCurrentDocument, saveBlobFile } from '../utils/fileDownload';

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const NO_CELL_MARGINS = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
};

type DocxAlignment = (typeof AlignmentType)[keyof typeof AlignmentType];

function toDocxAlignment(pos: BlockHorizontalPosition): DocxAlignment {
  switch (pos) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'full':
      return AlignmentType.JUSTIFIED;
    case 'left':
    case 'split':
    default:
      return AlignmentType.LEFT;
  }
}

interface DualScriptRunOpts {
  banglaFont: string;
  englishFont: string;
  size: number;
  bold?: boolean;
  underline?: {};
}

/**
 * Splits mixed Bangla + English text into script-aware TextRuns so Microsoft Word,
 * LibreOffice, and Google Docs render all Bangla text in `banglaFont` (e.g. Nikosh)
 * and all English/Latin text in `englishFont` (e.g. Arial / Times New Roman).
 *
 * IMPORTANT: Do NOT pass `name` inside the `font` object because `docx` discards
 * `ascii`/`hAnsi`/`cs`/`eastAsia` when `name` is present. Setting all four font slots
 * explicitly per run (with `hint: 'cs'` on Bangla runs) ensures Word, LibreOffice, and
 * Google Docs never fall back to Calibri/Times New Roman for bold headers, punctuation,
 * or distribution headings.
 */
function createDualScriptRuns(
  rawText: string,
  opts: DualScriptRunOpts
): TextRun[] {
  const text = normalizeBanglaNFC(rawText);
  const lines = text.split('\n');
  const runs: TextRun[] = [];
  const englishTokenPattern = /([A-Za-z0-9]+(?:[A-Za-z0-9@._/:+&-]*[A-Za-z0-9]+)*)/g;

  lines.forEach((line, lineIdx) => {
    const rawParts = line.split(englishTokenPattern);
    const segments = rawParts.filter((part) => part.length > 0);
    const effectiveSegments = segments.length > 0 ? segments : [''];

    effectiveSegments.forEach((segment, segIdx) => {
      const isEnglishSegment = /[A-Za-z0-9]/.test(segment);
      const runFont = isEnglishSegment
        ? {
            ascii: opts.englishFont,
            hAnsi: opts.englishFont,
            cs: opts.englishFont,
            eastAsia: opts.englishFont,
          }
        : {
            ascii: opts.banglaFont,
            hAnsi: opts.banglaFont,
            cs: opts.banglaFont,
            eastAsia: opts.banglaFont,
            hint: 'cs' as const,
          };

      runs.push(
        new TextRun({
          text: segment,
          font: runFont,
          language: {
            value: isEnglishSegment ? 'en-US' : 'bn-BD',
            bidirectional: 'bn-BD',
          },
          size: opts.size,
          bold: opts.bold,
          underline: opts.underline,
          break: lineIdx > 0 && segIdx === 0 ? 1 : undefined,
        })
      );
    });
  });

  return runs;
}

/**
 * Safely converts a base64 image Data URL (PNG/JPG/WebP/SVG) into a docx ImageRun
 * scaled proportionally inside maxWidthPx x maxHeightPx.
 */
async function createDocxImageRun(
  dataUrl: string | undefined,
  maxWidthPx: number,
  maxHeightPx: number
): Promise<ImageRun | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = dataUrl;
    });

    const naturalW = img.naturalWidth || maxWidthPx;
    const naturalH = img.naturalHeight || maxHeightPx;
    const ratio = Math.min(maxWidthPx / naturalW, maxHeightPx / naturalH, 1);
    const width = Math.max(12, Math.round(naturalW * ratio));
    const height = Math.max(12, Math.round(naturalH * ratio));

    const cleanedUrl = dataUrl.trim();
    const mimeMatch = cleanedUrl.match(
      /^data:image\/([a-zA-Z0-9+.-]+)(?:;[^,]*)?;base64,([\s\S]+)$/i
    );
    let imageType: 'png' | 'jpg' | 'gif' | 'bmp' = 'png';
    let base64Data = '';

    if (mimeMatch) {
      const rawFmt = mimeMatch[1].toLowerCase();
      const rawBase64 = mimeMatch[2].replace(/\s+/g, '');
      if (rawFmt === 'png') {
        imageType = 'png';
        base64Data = rawBase64;
      } else if (rawFmt === 'jpeg' || rawFmt === 'jpg') {
        imageType = 'jpg';
        base64Data = rawBase64;
      } else if (rawFmt === 'gif') {
        imageType = 'gif';
        base64Data = rawBase64;
      } else if (rawFmt === 'bmp') {
        imageType = 'bmp';
        base64Data = rawBase64;
      }
    }

    // Re-encode WebP/SVG/unknown formats to PNG via canvas so docx ImageRun always succeeds
    if (!base64Data) {
      const canvas = document.createElement('canvas');
      canvas.width = naturalW;
      canvas.height = naturalH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      const pngUrl = canvas.toDataURL('image/png');
      base64Data = pngUrl.split(',')[1] || '';
      imageType = 'png';
    }

    if (!base64Data) return null;

    const binaryStr = atob(base64Data);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    return new ImageRun({
      type: imageType,
      data: bytes,
      transformation: { width, height },
    });
  } catch {
    return null;
  }
}

/**
 * Wraps a block's generated DOCX elements to strictly honor per-block widthPercent,
 * horizontal placement (left / center / right), and minHeightPx from the A4 Preview.
 */
function wrapBlockContainerForDocx(
  block: TemplateSectionBlock,
  nodes: (Paragraph | Table)[]
): (Paragraph | Table)[] {
  if (nodes.length === 0) return [];

  const widthPct =
    block.widthPercent !== undefined &&
    block.widthPercent >= 30 &&
    block.widthPercent <= 100
      ? Math.round(block.widthPercent)
      : 100;

  const hasCustomHeight = Boolean(block.minHeightPx && block.minHeightPx > 24);
  const isNarrow = widthPct < 98;

  if (!isNarrow && !hasCustomHeight) {
    return nodes;
  }

  const rowHeight = hasCustomHeight
    ? {
        value: Math.round((block.minHeightPx || 0) * 15),
        rule: HeightRule.ATLEAST,
      }
    : undefined;

  const contentCell = new TableCell({
    width: { size: widthPct, type: WidthType.PERCENTAGE },
    borders: NO_BORDER,
    margins: NO_CELL_MARGINS,
    children: nodes,
  });

  if (!isNarrow) {
    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        borders: NO_BORDER,
        rows: [
          new TableRow({
            height: rowHeight,
            children: [contentCell],
          }),
        ],
      }),
    ];
  }

  const remainder = Math.max(2, 100 - widthPct);
  const makeSpacerCell = (pct: number) =>
    new TableCell({
      width: { size: pct, type: WidthType.PERCENTAGE },
      borders: NO_BORDER,
      margins: NO_CELL_MARGINS,
      children: [new Paragraph({ text: '' })],
    });

  let cells: TableCell[];
  if (block.position === 'center') {
    const leftGap = Math.floor(remainder / 2);
    const rightGap = remainder - leftGap;
    cells = [makeSpacerCell(leftGap), contentCell, makeSpacerCell(rightGap)];
  } else if (block.position === 'right') {
    cells = [makeSpacerCell(remainder), contentCell];
  } else {
    cells = [contentCell, makeSpacerCell(remainder)];
  }

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: NO_BORDER,
      rows: [
        new TableRow({
          height: rowHeight,
          children: cells,
        }),
      ],
    }),
  ];
}

/**
 * Builds the exact dual-date ("তারিখ: [বাংলা তারিখ / ইংরেজি তারিখ]") node matching the A4 Preview,
 * including the horizontal black divider line between Bangla and English dates.
 */
function buildDateBlockNodes(
  dateBn: string,
  dateEn: string,
  align: DocxAlignment,
  banglaFont: string,
  englishFont: string,
  fontSizeHalfPt: number
): (Paragraph | Table)[] {
  if (dateBn && dateEn) {
    const tableAlign =
      align === AlignmentType.RIGHT
        ? AlignmentType.RIGHT
        : align === AlignmentType.CENTER
        ? AlignmentType.CENTER
        : AlignmentType.LEFT;

    return [
      new Table({
        alignment: tableAlign,
        borders: NO_BORDER,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                verticalAlign: VerticalAlign.CENTER,
                borders: NO_BORDER,
                margins: { top: 0, bottom: 0, left: 0, right: 90 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: { before: 0, after: 0 },
                    children: createDualScriptRuns('তারিখ:', {
                      banglaFont,
                      englishFont,
                      size: fontSizeHalfPt,
                    }),
                  }),
                ],
              }),
              new TableCell({
                borders: NO_BORDER,
                margins: NO_CELL_MARGINS,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 30 },
                    border: {
                      bottom: {
                        style: BorderStyle.SINGLE,
                        size: 6,
                        color: '000000',
                        space: 2,
                      },
                    },
                    children: createDualScriptRuns(dateBn, {
                      banglaFont,
                      englishFont,
                      size: fontSizeHalfPt,
                    }),
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 30, after: 0 },
                    children: createDualScriptRuns(dateEn, {
                      banglaFont,
                      englishFont,
                      size: fontSizeHalfPt,
                    }),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ];
  }

  return [
    new Paragraph({
      alignment: align,
      spacing: { after: 0 },
      children: createDualScriptRuns(`তারিখ: ${dateBn || dateEn || ''}`, {
        banglaFont,
        englishFont,
        size: fontSizeHalfPt,
      }),
    }),
  ];
}

export function getDocumentFilename(
  docData: GeneratedDocumentData,
  settings: AppSettings,
  ext: 'docx' | 'doc' | 'pdf'
): string {
  const cleanSubject = (
    docData.subject ||
    docData.documentTypeName ||
    'সরকারি_পত্র'
  )
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 45)
    .replace(/\s+/g, '_');

  if (settings.namingConvention === 'memo_subject' && docData.memoNumber) {
    const cleanMemo = docData.memoNumber
      .replace(/[\\/:*?"<>|]/g, '_')
      .slice(0, 25);
    return `${cleanMemo}_${cleanSubject}.${ext}`;
  }
  const datePart = new Date().toISOString().slice(0, 10);
  return `${docData.documentTypeName}_${datePart}_${cleanSubject}.${ext}`;
}

/**
 * Generates a true A4 (210mm x 297mm) Microsoft Word (.docx) document that strictly
 * follows the live A4 OfficialDocumentPreview: block order, enabled flags, split columns,
 * swapSplitSides, per-block fontSizePt, widthPercent, minHeightPx, logos, signature image,
 * dual-date divider bar, CC signature, and custom blocks.
 */
export async function exportDocumentToDocx(
  rawDocData: GeneratedDocumentData,
  settings: AppSettings
): Promise<void> {
  const docData = deepNormalizeNFC(rawDocData);
  const { banglaFont, englishFont } = resolveDocumentFonts(docData, settings);
  const baseFontPt = settings.fontSizePt || 11.5;

  const makeRuns = (
    text: string,
    size: number,
    bold?: boolean,
    underline?: {}
  ) =>
    createDualScriptRuns(text, {
      banglaFont,
      englishFont,
      size,
      bold,
      underline,
    });

  const children: (Paragraph | Table)[] = [];
  const h = docData.header;
  const sig = docData.signature;

  const logoImageRun = h.logoDataUrl
    ? await createDocxImageRun(h.logoDataUrl, 52, 52)
    : null;
  const sigImageRun =
    sig.signatureImageDataUrl && sig.authorizeSignatureImage !== false
      ? await createDocxImageRun(sig.signatureImageDataUrl, 130, 48)
      : null;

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

  for (const block of effectiveBlocks) {
    if (!block.enabled) continue;

    const blockFontPt = block.fontSizePt || baseFontPt;
    const fontSizeHalfPt = Math.round(blockFontPt * 2);
    const blockNodes: (Paragraph | Table)[] = [];

    switch (block.type) {
      case 'header': {
        const isSplitHeader =
          block.position === 'split' ||
          (docData.layoutStyle === 'do_letter' && !docData.blockLayout);

        if (isSplitHeader) {
          const officeParagraphs: Paragraph[] = [];
          if (logoImageRun) {
            officeParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { after: 60 },
                children: [logoImageRun],
              })
            );
          }
          if (h.countryName) {
            officeParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { after: 30 },
                children: makeRuns(h.countryName, fontSizeHalfPt, true),
              })
            );
          }
          if (h.ministry) {
            officeParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { after: 30 },
                children: makeRuns(h.ministry, fontSizeHalfPt),
              })
            );
          }
          if (h.officeName) {
            officeParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { after: 30 },
                children: makeRuns(h.officeName, fontSizeHalfPt, true),
              })
            );
          }
          for (const addrLine of getRenderableHeaderAddressLines(
            h.officeAddress
          )) {
            officeParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { after: 30 },
                children: makeRuns(addrLine, fontSizeHalfPt),
              })
            );
          }
          if (officeParagraphs.length === 0) {
            officeParagraphs.push(new Paragraph({ text: '' }));
          }

          const signatoryParagraphs: Paragraph[] = [];
          if (sig.name) {
            signatoryParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 30 },
                children: makeRuns(sig.name, fontSizeHalfPt, true),
              })
            );
          }
          if (sig.designation) {
            signatoryParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 30 },
                children: makeRuns(sig.designation, fontSizeHalfPt),
              })
            );
          }
          if (sig.phone) {
            signatoryParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 20 },
                children: makeRuns(
                  `ফোন: ${sig.phone}`,
                  Math.max(16, Math.round(fontSizeHalfPt * 0.9))
                ),
              })
            );
          }
          if (sig.email) {
            signatoryParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 20 },
                children: makeRuns(
                  `ইমেইল: ${sig.email}`,
                  Math.max(16, Math.round(fontSizeHalfPt * 0.9))
                ),
              })
            );
          }
          if (signatoryParagraphs.length === 0) {
            signatoryParagraphs.push(new Paragraph({ text: '' }));
          }

          const leftSide = block.swapSplitSides
            ? signatoryParagraphs
            : officeParagraphs;
          const rightSide = block.swapSplitSides
            ? officeParagraphs
            : signatoryParagraphs;

          const bottomDividerBorder = {
            top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
          };

          blockNodes.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              layout: TableLayoutType.FIXED,
              borders: NO_BORDER,
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 55, type: WidthType.PERCENTAGE },
                      borders: bottomDividerBorder,
                      margins: { top: 0, bottom: 100, left: 0, right: 80 },
                      children: leftSide,
                    }),
                    new TableCell({
                      width: { size: 45, type: WidthType.PERCENTAGE },
                      borders: bottomDividerBorder,
                      margins: { top: 0, bottom: 100, left: 80, right: 0 },
                      children: rightSide,
                    }),
                  ],
                }),
              ],
            }),
            new Paragraph({ spacing: { after: 120 }, children: [] })
          );
          break;
        }

        const align =
          block.position === 'left'
            ? AlignmentType.LEFT
            : block.position === 'right'
            ? AlignmentType.RIGHT
            : AlignmentType.CENTER;

        if (logoImageRun) {
          blockNodes.push(
            new Paragraph({
              alignment: align,
              spacing: { after: 80 },
              children: [logoImageRun],
            })
          );
        }

        const headerRows: { text: string; bold?: boolean; size: number }[] = [];
        if (h.countryName) {
          headerRows.push({
            text: h.countryName,
            bold: true,
            size: Math.round(fontSizeHalfPt * 1.12),
          });
        }
        if (h.ministry) {
          headerRows.push({ text: h.ministry, size: fontSizeHalfPt });
        }
        if (h.division) {
          headerRows.push({ text: h.division, size: fontSizeHalfPt });
        }
        if (h.directorate) {
          headerRows.push({ text: h.directorate, size: fontSizeHalfPt });
        }
        if (h.department) {
          headerRows.push({ text: h.department, size: fontSizeHalfPt });
        }
        if (h.officeName) {
          headerRows.push({
            text: h.officeName,
            bold: true,
            size: Math.round(fontSizeHalfPt * 1.04),
          });
        }
        for (const addrLine of getRenderableHeaderAddressLines(
          h.officeAddress
        )) {
          headerRows.push({ text: addrLine, size: fontSizeHalfPt });
        }
        if (h.website) {
          headerRows.push({
            text: h.website,
            size: Math.max(16, Math.round(fontSizeHalfPt * 0.88)),
          });
        }

        headerRows.forEach((row, idx) => {
          blockNodes.push(
            new Paragraph({
              alignment: align,
              spacing: { after: idx === headerRows.length - 1 ? 200 : 35 },
              children: makeRuns(row.text, row.size, row.bold),
            })
          );
        });
        break;
      }

      case 'memo_date': {
        if (!docData.memoNumber && !docData.dateBn && !docData.dateEn) break;
        const memoLabel =
          block.customHeading ||
          (docData.layoutStyle === 'do_letter'
            ? 'আধা-সরকারি পত্র নং: '
            : 'স্মারক নং: ');

        if (block.position === 'split') {
          const memoParagraph = new Paragraph({
            alignment: block.swapSplitSides
              ? AlignmentType.RIGHT
              : AlignmentType.LEFT,
            spacing: { after: 0 },
            children: makeRuns(
              docData.memoNumber
                ? `${memoLabel}${docData.memoNumber}`
                : memoLabel.trim(),
              fontSizeHalfPt
            ),
          });

          const dateAlign = block.swapSplitSides
            ? AlignmentType.LEFT
            : AlignmentType.RIGHT;
          const dateNodes = buildDateBlockNodes(
            docData.dateBn,
            docData.dateEn,
            dateAlign,
            banglaFont,
            englishFont,
            fontSizeHalfPt
          );

          const firstCellChildren = block.swapSplitSides
            ? dateNodes
            : [memoParagraph];
          const secondCellChildren = block.swapSplitSides
            ? [memoParagraph]
            : dateNodes;

          blockNodes.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              layout: TableLayoutType.FIXED,
              borders: NO_BORDER,
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 55, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: { top: 0, bottom: 120, left: 0, right: 60 },
                      children: firstCellChildren,
                    }),
                    new TableCell({
                      width: { size: 45, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: { top: 0, bottom: 120, left: 60, right: 0 },
                      children: secondCellChildren,
                    }),
                  ],
                }),
              ],
            })
          );
        } else {
          const align = toDocxAlignment(block.position);
          if (docData.memoNumber) {
            blockNodes.push(
              new Paragraph({
                alignment: align,
                spacing: { after: 40 },
                children: makeRuns(
                  `${memoLabel}${docData.memoNumber}`,
                  fontSizeHalfPt
                ),
              })
            );
          }
          const dateNodes = buildDateBlockNodes(
            docData.dateBn,
            docData.dateEn,
            align,
            banglaFont,
            englishFont,
            fontSizeHalfPt
          );
          blockNodes.push(...dateNodes);
          blockNodes.push(
            new Paragraph({ spacing: { after: 120 }, children: [] })
          );
        }
        break;
      }

      case 'document_title': {
        const centeredTitle =
          block.customHeading ||
          getCenteredTitleForLayout(
            docData.layoutStyle,
            docData.documentTypeName
          );
        if (centeredTitle) {
          blockNodes.push(
            new Paragraph({
              alignment: toDocxAlignment(block.position),
              spacing: { before: 160, after: 160 },
              children: makeRuns(
                centeredTitle,
                Math.round(fontSizeHalfPt * 1.15),
                true,
                {}
              ),
            })
          );
        }
        break;
      }

      case 'recipient': {
        if (docData.recipients.length === 0) break;
        const align = toDocxAlignment(block.position);
        const headingLabel =
          block.customHeading !== undefined
            ? block.customHeading
            : docData.layoutStyle === 'do_letter'
            ? ''
            : 'প্রাপক:';
        if (headingLabel) {
          blockNodes.push(
            new Paragraph({
              alignment: align,
              spacing: { before: 100, after: 60 },
              children: makeRuns(headingLabel, fontSizeHalfPt, true),
            })
          );
        }

        docData.recipients.forEach((rec, recIdx) => {
          const lines: { text: string; bold?: boolean }[] = [];
          if (rec.name) {
            lines.push({
              text: rec.name,
              bold: docData.layoutStyle === 'do_letter',
            });
          }
          if (rec.designation) lines.push({ text: rec.designation });
          if (rec.office) lines.push({ text: rec.office });
          if (rec.address) lines.push({ text: rec.address });
          if (rec.additionalDetails) {
            lines.push({ text: rec.additionalDetails });
          }

          lines.forEach((l, i) => {
            const isLastLineOfRec = i === lines.length - 1;
            const isLastRec = recIdx === docData.recipients.length - 1;
            blockNodes.push(
              new Paragraph({
                alignment: align,
                spacing: {
                  after: isLastLineOfRec ? (isLastRec ? 180 : 110) : 30,
                },
                children: makeRuns(l.text, fontSizeHalfPt, l.bold),
              })
            );
          });
        });
        break;
      }

      case 'subject': {
        if (!docData.subject) break;
        blockNodes.push(
          new Paragraph({
            alignment: toDocxAlignment(block.position),
            spacing: { before: 80, after: 100 },
            children: makeRuns(
              `${block.customHeading || 'বিষয়:'} ${docData.subject}`,
              fontSizeHalfPt,
              true
            ),
          })
        );
        break;
      }

      case 'reference': {
        if (!docData.reference) break;
        blockNodes.push(
          new Paragraph({
            alignment: toDocxAlignment(block.position),
            spacing: { after: 140 },
            children: [
              ...makeRuns(
                `${block.customHeading || 'সূত্র:'} `,
                fontSizeHalfPt,
                true
              ),
              ...makeRuns(docData.reference, fontSizeHalfPt, false),
            ],
          })
        );
        break;
      }

      case 'salutation': {
        const sal = docData.salutation || block.sampleContent;
        if (!sal) break;
        blockNodes.push(
          new Paragraph({
            alignment: toDocxAlignment(block.position),
            spacing: { before: 40, after: 100 },
            children: makeRuns(sal, fontSizeHalfPt),
          })
        );
        break;
      }

      case 'main_body': {
        if (!docData.mainBody || docData.mainBody.length === 0) break;
        const align =
          block.position === 'center'
            ? AlignmentType.CENTER
            : block.position === 'right'
            ? AlignmentType.RIGHT
            : block.position === 'left'
            ? AlignmentType.LEFT
            : AlignmentType.JUSTIFIED;

        docData.mainBody.forEach((para, idx) => {
          const numberedPrefix =
            docData.mainBody.length > 1 &&
            idx > 0 &&
            docData.layoutStyle === 'official_letter'
              ? `${toBengaliDigits(idx + 1)}। `
              : '';
          const isLast = idx === docData.mainBody.length - 1;

          blockNodes.push(
            new Paragraph({
              alignment: align,
              indent:
                block.position === 'center' ? undefined : { firstLine: 360 },
              spacing: { after: isLast ? 200 : 140, line: 340 },
              children: makeRuns(`${numberedPrefix}${para}`, fontSizeHalfPt),
            })
          );
        });
        break;
      }

      case 'attachments': {
        if (!docData.attachments || docData.attachments.length === 0) break;
        const align = toDocxAlignment(block.position);
        blockNodes.push(
          new Paragraph({
            alignment: align,
            spacing: { before: 100, after: 60 },
            children: makeRuns(
              block.customHeading || 'সংযুক্তি:',
              fontSizeHalfPt,
              true
            ),
          })
        );
        docData.attachments.forEach((att, idx) => {
          const isLast = idx === docData.attachments.length - 1;
          blockNodes.push(
            new Paragraph({
              alignment: align,
              indent: align === AlignmentType.LEFT ? { left: 180 } : undefined,
              spacing: { after: isLast ? 180 : 40 },
              children: makeRuns(
                `${toBengaliDigits(idx + 1)}. ${att}`,
                fontSizeHalfPt
              ),
            })
          );
        });
        break;
      }

      case 'signature': {
        const sigParagraphs: Paragraph[] = [];
        if (docData.closing) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 200, after: sigImageRun ? 60 : 360 },
              children: makeRuns(docData.closing, fontSizeHalfPt),
            })
          );
        } else if (!sigImageRun) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 200, after: 320 },
              children: makeRuns(' ', fontSizeHalfPt),
            })
          );
        }

        if (sigImageRun) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: docData.closing ? 0 : 120, after: 40 },
              children: [sigImageRun],
            })
          );
        }

        if (sig.name) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 30 },
              children: makeRuns(`(${sig.name})`, fontSizeHalfPt, true),
            })
          );
        }
        if (sig.designation) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 30 },
              children: makeRuns(sig.designation, fontSizeHalfPt),
            })
          );
        }
        if (sig.office) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 30 },
              children: makeRuns(sig.office, fontSizeHalfPt),
            })
          );
        }
        if (sig.phone) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 20 },
              children: makeRuns(
                `ফোন: ${sig.phone}`,
                Math.max(16, Math.round(fontSizeHalfPt * 0.9))
              ),
            })
          );
        }
        if (sig.email) {
          sigParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 120 },
              children: makeRuns(
                `ইমেইল: ${sig.email}`,
                Math.max(16, Math.round(fontSizeHalfPt * 0.9))
              ),
            })
          );
        }

        const isNarrowBlock =
          block.widthPercent !== undefined && block.widthPercent < 90;
        if (block.position === 'center' || isNarrowBlock) {
          blockNodes.push(...sigParagraphs);
        } else {
          const leftChildren =
            block.position === 'left'
              ? sigParagraphs
              : [new Paragraph({ text: '' })];
          const rightChildren =
            block.position === 'left'
              ? [new Paragraph({ text: '' })]
              : sigParagraphs;

          blockNodes.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              layout: TableLayoutType.FIXED,
              borders: NO_BORDER,
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 52, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: NO_CELL_MARGINS,
                      children: leftChildren,
                    }),
                    new TableCell({
                      width: { size: 48, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: NO_CELL_MARGINS,
                      children: rightChildren,
                    }),
                  ],
                }),
              ],
            })
          );
        }
        break;
      }

      case 'distribution': {
        if (!docData.distribution || docData.distribution.length === 0) break;
        const align =
          block.position === 'center'
            ? AlignmentType.CENTER
            : block.position === 'right'
            ? AlignmentType.RIGHT
            : AlignmentType.LEFT;

        const sfDist = block.sampleFields || {};
        const templateDistMemo = sfDist.distMemoText;
        const customMemoLabelMatch = templateDistMemo?.match(/^([^:]+:\s*)/);
        const memoLabelPrefix = customMemoLabelMatch
          ? customMemoLabelMatch[1]
          : 'স্মারক নং: ';
        const defaultDistMemo = docData.memoNumber
          ? `${memoLabelPrefix}${docData.memoNumber}/১(${toBengaliDigits(
              docData.distribution.length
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

        if (distMemoDisplay || distDateDisplay) {
          blockNodes.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              layout: TableLayoutType.FIXED,
              borders: NO_BORDER,
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 62, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: NO_CELL_MARGINS,
                      children: [
                        new Paragraph({
                          spacing: { before: 180, after: 80 },
                          children: makeRuns(distMemoDisplay, fontSizeHalfPt),
                        }),
                      ],
                    }),
                    new TableCell({
                      width: { size: 38, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: NO_CELL_MARGINS,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          spacing: { before: 180, after: 80 },
                          children: makeRuns(distDateDisplay, fontSizeHalfPt),
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            })
          );
        }

        blockNodes.push(
          new Paragraph({
            alignment: align,
            spacing: { before: 100, after: 80 },
            children: makeRuns(
              docData.distributionHeading ||
                block.customHeading ||
                'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো:',
              fontSizeHalfPt,
              true
            ),
          })
        );

        docData.distribution.forEach((item, index) => {
          const noteSuffix = item.actionNote ? ` — (${item.actionNote})` : '';
          blockNodes.push(
            new Paragraph({
              alignment: align,
              spacing: { after: 50 },
              children: makeRuns(
                `${toBengaliDigits(index + 1)}। ${
                  item.recipientText
                }${noteSuffix}।`,
                fontSizeHalfPt
              ),
            })
          );
        });
        break;
      }

      case 'cc_signature': {
        if (
          !docData.distribution ||
          docData.distribution.length === 0 ||
          !sig.designation
        ) {
          break;
        }

        const ccParagraphs: Paragraph[] = [];
        if (sig.name) {
          ccParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 240, after: 30 },
              children: makeRuns(`(${sig.name})`, fontSizeHalfPt, true),
            })
          );
        }
        ccParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: sig.name ? 0 : 240, after: 30 },
            children: makeRuns(sig.designation, fontSizeHalfPt),
          })
        );
        if (sig.office) {
          ccParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 100 },
              children: makeRuns(sig.office, fontSizeHalfPt),
            })
          );
        }

        const isNarrowBlock =
          block.widthPercent !== undefined && block.widthPercent < 90;
        if (block.position === 'center' || isNarrowBlock) {
          blockNodes.push(...ccParagraphs);
        } else {
          const leftChildren =
            block.position === 'left'
              ? ccParagraphs
              : [new Paragraph({ text: '' })];
          const rightChildren =
            block.position === 'left'
              ? [new Paragraph({ text: '' })]
              : ccParagraphs;

          blockNodes.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              layout: TableLayoutType.FIXED,
              borders: NO_BORDER,
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 54, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: NO_CELL_MARGINS,
                      children: leftChildren,
                    }),
                    new TableCell({
                      width: { size: 46, type: WidthType.PERCENTAGE },
                      borders: NO_BORDER,
                      margins: NO_CELL_MARGINS,
                      children: rightChildren,
                    }),
                  ],
                }),
              ],
            })
          );
        }
        break;
      }

      case 'custom_block': {
        if (!block.customHeading && !block.sampleContent) break;
        const align = toDocxAlignment(block.position);
        if (block.customHeading) {
          blockNodes.push(
            new Paragraph({
              alignment: align,
              spacing: { before: 100, after: 40 },
              children: makeRuns(block.customHeading, fontSizeHalfPt, true),
            })
          );
        }
        if (block.sampleContent) {
          blockNodes.push(
            new Paragraph({
              alignment: align,
              spacing: { after: 120, line: 320 },
              children: makeRuns(block.sampleContent, fontSizeHalfPt),
            })
          );
        }
        break;
      }

      default:
        break;
    }

    children.push(...wrapBlockContainerForDocx(block, blockNodes));
  }

  const docxDoc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: {
              ascii: banglaFont,
              hAnsi: banglaFont,
              cs: banglaFont,
              eastAsia: banglaFont,
              hint: 'cs',
            },
            language: {
              value: 'bn-BD',
              bidirectional: 'bn-BD',
            },
            size: Math.round(baseFontPt * 2),
            color: '000000',
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
            },
            margin: {
              top: convertMillimetersToTwip(settings.marginTopMm || 20),
              bottom: convertMillimetersToTwip(settings.marginBottomMm || 20),
              left: convertMillimetersToTwip(settings.marginLeftMm || 25),
              right: convertMillimetersToTwip(settings.marginRightMm || 20),
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(docxDoc);
  await saveBlobFile(
    blob,
    getDocumentFilename(docData, settings, 'docx'),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

function escapeDocHtml(value: string | undefined | null): string {
  const normalized = normalizeBanglaNFC(value);
  return normalized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toDocCssAlignment(pos: BlockHorizontalPosition): string {
  switch (pos) {
    case 'center':
      return 'center';
    case 'right':
      return 'right';
    case 'full':
      return 'justify';
    case 'left':
    case 'split':
    default:
      return 'left';
  }
}

/**
 * Generates an MS Word compatible (.doc) HTML/XML file with UTF-8 + Bangla language
 * metadata (`lang="bn"`, `<body lang="BN">`), `mso-bidi-font-family` complex-script
 * CSS declarations, and NFC + precomposed nukta normalization (য়, ড়, ঢ়).
 */
export async function exportDocumentToDoc(
  rawDocData: GeneratedDocumentData,
  settings: AppSettings
): Promise<void> {
  const docData = deepNormalizeNFC(rawDocData);
  const { banglaFont } = resolveDocumentFonts(docData, settings);
  const baseFontPt = settings.fontSizePt || 11.5;

  const fontDecl = `font-family: '${banglaFont}', 'Kalpurush', 'SolaimanLipi', sans-serif; mso-ascii-font-family: '${banglaFont}'; mso-hansi-font-family: '${banglaFont}'; mso-bidi-font-family: '${banglaFont}';`;
  const pStyleBase = `margin: 0; padding: 0; ${fontDecl}`;

  const h = docData.header;
  const sig = docData.signature;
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

  const blockHtmlList: string[] = [];

  for (const block of effectiveBlocks) {
    if (!block.enabled) continue;
    const blockFontPt = block.fontSizePt || baseFontPt;
    const widthPct =
      block.widthPercent !== undefined &&
      block.widthPercent >= 30 &&
      block.widthPercent <= 100
        ? Math.round(block.widthPercent)
        : 100;
    const minHeightCss =
      block.minHeightPx && block.minHeightPx > 24
        ? `min-height: ${Math.round(block.minHeightPx)}px;`
        : '';
    const blockWrapperStyle = `width: ${widthPct}%; font-size: ${blockFontPt}pt; ${minHeightCss} ${fontDecl}`;

    let innerHtml = '';

    switch (block.type) {
      case 'header': {
        const isSplitHeader =
          block.position === 'split' ||
          (docData.layoutStyle === 'do_letter' && !docData.blockLayout);
        const addressLines = getRenderableHeaderAddressLines(h.officeAddress);
        const logoHtml = h.logoDataUrl
          ? `<p style="${pStyleBase} margin-bottom: 4pt;"><img src="${h.logoDataUrl}" width="48" height="48" style="object-fit: contain;" alt="Logo" /></p>`
          : '';

        if (isSplitHeader) {
          const leftHtml = [
            logoHtml,
            h.countryName
              ? `<p style="${pStyleBase} font-weight: bold;">${escapeDocHtml(h.countryName)}</p>`
              : '',
            h.ministry
              ? `<p style="${pStyleBase}">${escapeDocHtml(h.ministry)}</p>`
              : '',
            h.officeName
              ? `<p style="${pStyleBase} font-weight: bold;">${escapeDocHtml(h.officeName)}</p>`
              : '',
            ...addressLines.map(
              (line) => `<p style="${pStyleBase}">${escapeDocHtml(line)}</p>`
            ),
          ]
            .filter(Boolean)
            .join('\n');

          const rightHtml = [
            sig.name
              ? `<p style="${pStyleBase} font-weight: bold;">${escapeDocHtml(sig.name)}</p>`
              : '',
            sig.designation
              ? `<p style="${pStyleBase}">${escapeDocHtml(sig.designation)}</p>`
              : '',
            sig.phone
              ? `<p style="${pStyleBase} font-size: ${Math.round(blockFontPt * 0.9 * 10) / 10}pt;">ফোন: ${escapeDocHtml(sig.phone)}</p>`
              : '',
            sig.email
              ? `<p style="${pStyleBase} font-size: ${Math.round(blockFontPt * 0.9 * 10) / 10}pt;">ইমেইল: ${escapeDocHtml(sig.email)}</p>`
              : '',
          ]
            .filter(Boolean)
            .join('\n');

          const col1 = block.swapSplitSides ? rightHtml : leftHtml;
          const col2 = block.swapSplitSides ? leftHtml : rightHtml;
          const align1 = block.swapSplitSides ? 'right' : 'left';
          const align2 = block.swapSplitSides ? 'left' : 'right';

          innerHtml = `
            <table style="width: 100%; border-collapse: collapse; border-bottom: 1px solid #cbd5e1; margin-bottom: 10pt; ${fontDecl}">
              <tr>
                <td style="width: 55%; vertical-align: top; text-align: ${align1}; padding-bottom: 6pt; ${fontDecl}">${col1}</td>
                <td style="width: 45%; vertical-align: top; text-align: ${align2}; padding-bottom: 6pt; ${fontDecl}">${col2}</td>
              </tr>
            </table>`;
        } else {
          const align = toDocCssAlignment(block.position);
          const rows = [
            logoHtml,
            h.countryName
              ? `<p style="${pStyleBase} text-align: ${align}; font-size: ${Math.round(blockFontPt * 1.12 * 10) / 10}pt; font-weight: bold;">${escapeDocHtml(h.countryName)}</p>`
              : '',
            h.ministry
              ? `<p style="${pStyleBase} text-align: ${align};">${escapeDocHtml(h.ministry)}</p>`
              : '',
            h.division
              ? `<p style="${pStyleBase} text-align: ${align};">${escapeDocHtml(h.division)}</p>`
              : '',
            h.directorate
              ? `<p style="${pStyleBase} text-align: ${align};">${escapeDocHtml(h.directorate)}</p>`
              : '',
            h.department
              ? `<p style="${pStyleBase} text-align: ${align};">${escapeDocHtml(h.department)}</p>`
              : '',
            h.officeName
              ? `<p style="${pStyleBase} text-align: ${align}; font-weight: bold;">${escapeDocHtml(h.officeName)}</p>`
              : '',
            ...addressLines.map(
              (line) =>
                `<p style="${pStyleBase} text-align: ${align};">${escapeDocHtml(line)}</p>`
            ),
          ].filter(Boolean);
          innerHtml = `<div style="text-align: ${align}; margin-bottom: 10pt; ${fontDecl}">${rows.join('\n')}</div>`;
        }
        break;
      }

      case 'memo_date': {
        if (!docData.memoNumber && !docData.dateBn && !docData.dateEn) break;
        const memoLabel =
          block.customHeading ||
          (docData.layoutStyle === 'do_letter'
            ? 'আধা-সরকারি পত্র নং: '
            : 'স্মারক নং: ');
        const memoText = docData.memoNumber
          ? `${memoLabel}${docData.memoNumber}`
          : memoLabel.trim();

        const buildDateHtml = (alignVal: string) => {
          if (docData.dateBn && docData.dateEn) {
            return `
              <table style="display: inline-table; border-collapse: collapse; ${fontDecl}">
                <tr>
                  <td rowspan="2" style="vertical-align: middle; padding-right: 6pt; text-align: ${alignVal}; ${fontDecl}">তারিখ:</td>
                  <td style="text-align: center; border-bottom: 1px solid #000000; padding-bottom: 2pt; ${fontDecl}">${escapeDocHtml(docData.dateBn)}</td>
                </tr>
                <tr>
                  <td style="text-align: center; padding-top: 2pt; ${fontDecl}">${escapeDocHtml(docData.dateEn)}</td>
                </tr>
              </table>`;
          }
          return `<p style="${pStyleBase} text-align: ${alignVal};">তারিখ: ${escapeDocHtml(docData.dateBn || docData.dateEn || '')}</p>`;
        };

        if (block.position === 'split') {
          const memoCell = `<p style="${pStyleBase}">${escapeDocHtml(memoText)}</p>`;
          const dateCell = buildDateHtml(block.swapSplitSides ? 'left' : 'right');
          innerHtml = `
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 10pt; ${fontDecl}">
              <tr>
                <td style="width: 55%; vertical-align: middle; text-align: left; ${fontDecl}">${block.swapSplitSides ? dateCell : memoCell}</td>
                <td style="width: 45%; vertical-align: middle; text-align: right; ${fontDecl}">${block.swapSplitSides ? memoCell : dateCell}</td>
              </tr>
            </table>`;
        } else {
          const align = toDocCssAlignment(block.position);
          innerHtml = `
            <div style="text-align: ${align}; margin-bottom: 10pt; ${fontDecl}">
              ${docData.memoNumber ? `<p style="${pStyleBase} text-align: ${align}; margin-bottom: 3pt;">${escapeDocHtml(memoText)}</p>` : ''}
              ${buildDateHtml(align)}
            </div>`;
        }
        break;
      }

      case 'document_title': {
        const centeredTitle =
          block.customHeading ||
          getCenteredTitleForLayout(
            docData.layoutStyle,
            docData.documentTypeName
          );
        if (centeredTitle) {
          const align = toDocCssAlignment(block.position);
          innerHtml = `<p style="${pStyleBase} text-align: ${align}; font-size: ${Math.round(blockFontPt * 1.15 * 10) / 10}pt; font-weight: bold; text-decoration: underline; margin: 8pt 0;">${escapeDocHtml(centeredTitle)}</p>`;
        }
        break;
      }

      case 'recipient': {
        if (docData.recipients.length === 0) break;
        const align = toDocCssAlignment(block.position);
        const headingLabel =
          block.customHeading !== undefined
            ? block.customHeading
            : docData.layoutStyle === 'do_letter'
            ? ''
            : 'প্রাপক:';
        const parts: string[] = [];
        if (headingLabel) {
          parts.push(
            `<p style="${pStyleBase} text-align: ${align}; font-weight: bold; margin-bottom: 3pt;">${escapeDocHtml(headingLabel)}</p>`
          );
        }
        docData.recipients.forEach((rec, recIdx) => {
          const lines = [
            rec.name,
            rec.designation,
            rec.office,
            rec.address,
            rec.additionalDetails,
          ].filter(Boolean);
          lines.forEach((l, i) => {
            const isLastLine = i === lines.length - 1;
            const mb = isLastLine
              ? recIdx === docData.recipients.length - 1
                ? '10pt'
                : '6pt'
              : '1pt';
            const boldStyle =
              i === 0 && docData.layoutStyle === 'do_letter'
                ? 'font-weight: bold;'
                : '';
            parts.push(
              `<p style="${pStyleBase} text-align: ${align}; margin-bottom: ${mb}; ${boldStyle}">${escapeDocHtml(l)}</p>`
            );
          });
        });
        innerHtml = parts.join('\n');
        break;
      }

      case 'subject': {
        if (!docData.subject) break;
        const align = toDocCssAlignment(block.position);
        innerHtml = `<p style="${pStyleBase} text-align: ${align}; font-weight: bold; margin: 5pt 0 6pt 0;">${escapeDocHtml(block.customHeading || 'বিষয়:')} ${escapeDocHtml(docData.subject)}</p>`;
        break;
      }

      case 'reference': {
        if (!docData.reference) break;
        const align = toDocCssAlignment(block.position);
        innerHtml = `<p style="${pStyleBase} text-align: ${align}; margin-bottom: 8pt;"><span style="font-weight: bold; ${fontDecl}">${escapeDocHtml(block.customHeading || 'সূত্র:')}</span> ${escapeDocHtml(docData.reference)}</p>`;
        break;
      }

      case 'salutation': {
        const sal = docData.salutation || block.sampleContent;
        if (!sal) break;
        const align = toDocCssAlignment(block.position);
        innerHtml = `<p style="${pStyleBase} text-align: ${align}; margin: 4pt 0 6pt 0;">${escapeDocHtml(sal)}</p>`;
        break;
      }

      case 'main_body': {
        if (!docData.mainBody || docData.mainBody.length === 0) break;
        const align =
          block.position === 'center'
            ? 'center'
            : block.position === 'right'
            ? 'right'
            : block.position === 'left'
            ? 'left'
            : 'justify';
        const indentCss = block.position === 'center' ? '' : 'text-indent: 24pt;';
        innerHtml = docData.mainBody
          .map((para, idx) => {
            const numberedPrefix =
              docData.mainBody.length > 1 &&
              idx > 0 &&
              docData.layoutStyle === 'official_letter'
                ? `${toBengaliDigits(idx + 1)}। `
                : '';
            const mb = idx === docData.mainBody.length - 1 ? '12pt' : '7pt';
            return `<p style="${pStyleBase} text-align: ${align}; ${indentCss} line-height: 1.55; margin-bottom: ${mb};">${escapeDocHtml(numberedPrefix + para)}</p>`;
          })
          .join('\n');
        break;
      }

      case 'attachments': {
        if (!docData.attachments || docData.attachments.length === 0) break;
        const align = toDocCssAlignment(block.position);
        const listHtml = docData.attachments
          .map(
            (att, idx) =>
              `<p style="${pStyleBase} text-align: ${align}; padding-left: ${align === 'left' ? '12pt' : '0'}; margin-bottom: ${idx === docData.attachments.length - 1 ? '10pt' : '2pt'};">${escapeDocHtml(`${toBengaliDigits(idx + 1)}. ${att}`)}</p>`
          )
          .join('\n');
        innerHtml = `<p style="${pStyleBase} text-align: ${align}; font-weight: bold; margin: 6pt 0 3pt 0;">${escapeDocHtml(block.customHeading || 'সংযুক্তি:')}</p>\n${listHtml}`;
        break;
      }

      case 'signature': {
        const hasSigImage = Boolean(
          sig.signatureImageDataUrl && sig.authorizeSignatureImage !== false
        );
        const sigParts: string[] = [];
        if (docData.closing) {
          sigParts.push(
            `<p style="${pStyleBase} text-align: center; margin-bottom: ${hasSigImage ? '4pt' : '24pt'};">${escapeDocHtml(docData.closing)}</p>`
          );
        } else if (!hasSigImage) {
          sigParts.push(`<p style="${pStyleBase} margin-bottom: 24pt;">&nbsp;</p>`);
        }
        if (hasSigImage && sig.signatureImageDataUrl) {
          sigParts.push(
            `<p style="${pStyleBase} text-align: center; margin-bottom: 4pt;"><img src="${sig.signatureImageDataUrl}" width="130" height="48" style="max-height: 48px; object-fit: contain;" alt="Signature" /></p>`
          );
        }
        if (sig.name) {
          sigParts.push(
            `<p style="${pStyleBase} text-align: center; font-weight: bold;">(${escapeDocHtml(sig.name)})</p>`
          );
        }
        if (sig.designation) {
          sigParts.push(
            `<p style="${pStyleBase} text-align: center;">${escapeDocHtml(sig.designation)}</p>`
          );
        }
        if (sig.office) {
          sigParts.push(
            `<p style="${pStyleBase} text-align: center;">${escapeDocHtml(sig.office)}</p>`
          );
        }
        if (sig.phone) {
          sigParts.push(
            `<p style="${pStyleBase} text-align: center; font-size: ${Math.round(blockFontPt * 0.9 * 10) / 10}pt;">ফোন: ${escapeDocHtml(sig.phone)}</p>`
          );
        }
        if (sig.email) {
          sigParts.push(
            `<p style="${pStyleBase} text-align: center; font-size: ${Math.round(blockFontPt * 0.9 * 10) / 10}pt;">ইমেইল: ${escapeDocHtml(sig.email)}</p>`
          );
        }
        const sigContent = sigParts.join('\n');
        const isNarrowBlock =
          block.widthPercent !== undefined && block.widthPercent < 90;
        if (block.position === 'center' || isNarrowBlock) {
          innerHtml = `<div style="margin-top: 12pt; margin-bottom: 8pt; ${fontDecl}">${sigContent}</div>`;
        } else {
          const isLeft = block.position === 'left';
          innerHtml = `
            <table style="width: 100%; border-collapse: collapse; margin-top: 12pt; margin-bottom: 8pt; ${fontDecl}">
              <tr>
                <td style="width: 52%; vertical-align: top; ${fontDecl}">${isLeft ? sigContent : ''}</td>
                <td style="width: 48%; vertical-align: top; ${fontDecl}">${isLeft ? '' : sigContent}</td>
              </tr>
            </table>`;
        }
        break;
      }

      case 'distribution': {
        if (!docData.distribution || docData.distribution.length === 0) break;
        const align = toDocCssAlignment(block.position);
        const sfDist = block.sampleFields || {};
        const templateDistMemo = sfDist.distMemoText;
        const customMemoLabelMatch = templateDistMemo?.match(/^([^:]+:\s*)/);
        const memoLabelPrefix = customMemoLabelMatch
          ? customMemoLabelMatch[1]
          : 'স্মারক নং: ';
        const defaultDistMemo = docData.memoNumber
          ? `${memoLabelPrefix}${docData.memoNumber}/১(${toBengaliDigits(
              docData.distribution.length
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

        const topRowHtml =
          distMemoDisplay || distDateDisplay
            ? `
              <table style="width: 100%; border-collapse: collapse; margin-top: 10pt; margin-bottom: 5pt; ${fontDecl}">
                <tr>
                  <td style="width: 62%; text-align: left; ${fontDecl}">${escapeDocHtml(distMemoDisplay)}</td>
                  <td style="width: 38%; text-align: right; ${fontDecl}">${escapeDocHtml(distDateDisplay)}</td>
                </tr>
              </table>`
            : '';

        const headingText =
          docData.distributionHeading ||
          block.customHeading ||
          'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো:';
        const itemsHtml = docData.distribution
          .map((item, idx) => {
            const noteSuffix = item.actionNote ? ` — (${item.actionNote})` : '';
            return `<p style="${pStyleBase} text-align: ${align}; margin-bottom: 2pt;">${escapeDocHtml(`${toBengaliDigits(idx + 1)}। ${item.recipientText}${noteSuffix}।`)}</p>`;
          })
          .join('\n');

        innerHtml = `${topRowHtml}\n<p style="${pStyleBase} text-align: ${align}; font-weight: bold; margin: 6pt 0 4pt 0;">${escapeDocHtml(headingText)}</p>\n${itemsHtml}`;
        break;
      }

      case 'cc_signature': {
        if (
          !docData.distribution ||
          docData.distribution.length === 0 ||
          !sig.designation
        ) {
          break;
        }
        const ccParts: string[] = [];
        if (sig.name) {
          ccParts.push(
            `<p style="${pStyleBase} text-align: center; font-weight: bold;">(${escapeDocHtml(sig.name)})</p>`
          );
        }
        ccParts.push(
          `<p style="${pStyleBase} text-align: center;">${escapeDocHtml(sig.designation)}</p>`
        );
        if (sig.office) {
          ccParts.push(
            `<p style="${pStyleBase} text-align: center;">${escapeDocHtml(sig.office)}</p>`
          );
        }
        const ccContent = ccParts.join('\n');
        const isNarrowBlock =
          block.widthPercent !== undefined && block.widthPercent < 90;
        if (block.position === 'center' || isNarrowBlock) {
          innerHtml = `<div style="margin-top: 16pt; margin-bottom: 8pt; ${fontDecl}">${ccContent}</div>`;
        } else {
          const isLeft = block.position === 'left';
          innerHtml = `
            <table style="width: 100%; border-collapse: collapse; margin-top: 16pt; margin-bottom: 8pt; ${fontDecl}">
              <tr>
                <td style="width: 54%; vertical-align: top; ${fontDecl}">${isLeft ? ccContent : ''}</td>
                <td style="width: 46%; vertical-align: top; ${fontDecl}">${isLeft ? '' : ccContent}</td>
              </tr>
            </table>`;
        }
        break;
      }

      case 'custom_block': {
        if (!block.customHeading && !block.sampleContent) break;
        const align = toDocCssAlignment(block.position);
        innerHtml = [
          block.customHeading
            ? `<p style="${pStyleBase} text-align: ${align}; font-weight: bold; margin: 6pt 0 2pt 0;">${escapeDocHtml(block.customHeading)}</p>`
            : '',
          block.sampleContent
            ? `<p style="${pStyleBase} text-align: ${align}; white-space: pre-wrap; margin-bottom: 8pt;">${escapeDocHtml(block.sampleContent)}</p>`
            : '',
        ]
          .filter(Boolean)
          .join('\n');
        break;
      }

      default:
        break;
    }

    if (innerHtml) {
      blockHtmlList.push(`<div style="${blockWrapperStyle}">${innerHtml}</div>`);
    }
  }

  const mTop = settings.marginTopMm || 20;
  const mBottom = settings.marginBottomMm || 20;
  const mLeft = settings.marginLeftMm || 25;
  const mRight = settings.marginRightMm || 20;

  const rawHtmlDocument = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40"
      lang="bn">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
  <title>${escapeDocHtml(docData.title || docData.subject || 'সরকারি পত্র')}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page Section1 {
      size: 210mm 297mm;
      margin: ${mTop}mm ${mRight}mm ${mBottom}mm ${mLeft}mm;
      mso-header-margin: 10mm;
      mso-footer-margin: 10mm;
    }
    div.Section1 {
      page: Section1;
    }
    body, p, div, td, th, li, span, h1, h2 {
      ${fontDecl}
      color: #000000;
    }
    p {
      margin: 0;
      padding: 0;
      font-size: ${baseFontPt}pt;
      line-height: 1.5;
    }
  </style>
</head>
<body lang="BN" style="${fontDecl} font-size: ${baseFontPt}pt; line-height: 1.5; color: #000000;">
  <div class="Section1" lang="BN" style="${fontDecl}">
    ${blockHtmlList.join('\n')}
  </div>
</body>
</html>`;

  const normalizedHtml = normalizeBanglaNFC(rawHtmlDocument);
  const blob = new Blob(['\ufeff', normalizedHtml], {
    type: 'application/msword;charset=utf-8',
  });
  await saveBlobFile(
    blob,
    getDocumentFilename(docData, settings, 'doc'),
    'application/msword;charset=utf-8'
  );
}

export function exportDocumentToPdfPrint(): void {
  printCurrentDocument('সরকারি_পত্র');
}

export function formatPlainTextDocument(rawDocData: GeneratedDocumentData): string {
  const docData = deepNormalizeNFC(rawDocData);
  const h = docData.header;
  const sig = docData.signature;
  const effectiveBlocks = getEffectiveTemplateBlocks(docData.blockLayout, {
    layoutStyle: docData.layoutStyle,
    nameBn: docData.documentTypeName,
  });

  const sections: string[] = [];

  for (const block of effectiveBlocks) {
    if (!block.enabled) continue;
    switch (block.type) {
      case 'header':
        sections.push(
          [
            h.countryName,
            h.ministry,
            h.division,
            h.directorate,
            h.department,
            h.officeName,
            ...getRenderableHeaderAddressLines(h.officeAddress),
          ]
            .filter(Boolean)
            .join('\n')
        );
        break;
      case 'memo_date':
        sections.push(
          `স্মারক নং: ${docData.memoNumber || ''}\t\tতারিখ: ${
            docData.dateBn || ''
          } / ${docData.dateEn || ''}`
        );
        break;
      case 'document_title':
        sections.push(
          block.customHeading ||
            getCenteredTitleForLayout(
              docData.layoutStyle,
              docData.documentTypeName
            )
        );
        break;
      case 'recipient':
        if (docData.recipients.length > 0) {
          sections.push(
            `${block.customHeading || 'প্রাপক:'}\n` +
              docData.recipients
                .map((r) =>
                  [r.name, r.designation, r.office, r.address]
                    .filter(Boolean)
                    .join('\n')
                )
                .join('\n\n')
          );
        }
        break;
      case 'subject':
        if (docData.subject) {
          sections.push(`${block.customHeading || 'বিষয়:'} ${docData.subject}`);
        }
        break;
      case 'reference':
        if (docData.reference) {
          sections.push(
            `${block.customHeading || 'সূত্র:'} ${docData.reference}`
          );
        }
        break;
      case 'salutation':
        if (docData.salutation) {
          sections.push(docData.salutation);
        }
        break;
      case 'main_body':
        if (docData.mainBody.length > 0) {
          sections.push(
            docData.mainBody
              .map((p, idx) =>
                docData.mainBody.length > 1 && idx > 0
                  ? `${toBengaliDigits(idx + 1)}। ${p}`
                  : p
              )
              .join('\n\n')
          );
        }
        break;
      case 'attachments':
        if (docData.attachments.length > 0) {
          sections.push(
            `${block.customHeading || 'সংযুক্তি:'}\n` +
              docData.attachments
                .map((a, i) => `${toBengaliDigits(i + 1)}. ${a}`)
                .join('\n')
          );
        }
        break;
      case 'signature':
        sections.push(
          [
            docData.closing,
            sig.name ? `(${sig.name})` : '',
            sig.designation,
            sig.office,
            sig.phone ? `ফোন: ${sig.phone}` : '',
            sig.email ? `ইমেইল: ${sig.email}` : '',
          ]
            .filter(Boolean)
            .join('\n')
        );
        break;
      case 'distribution':
        if (docData.distribution.length > 0) {
          const distMemoLine =
            docData.distributionMemoText !== undefined
              ? docData.distributionMemoText
              : docData.memoNumber
              ? `স্মারক নং: ${docData.memoNumber}/১(${toBengaliDigits(
                  docData.distribution.length
                )})`
              : block.sampleFields?.distMemoText || '';
          const distDateLine =
            docData.distributionDateText !== undefined
              ? docData.distributionDateText
              : docData.dateEn || docData.dateBn
              ? `তারিখ: ${docData.dateEn || docData.dateBn}`
              : block.sampleFields?.distDateText || '';
          const topLine = [distMemoLine, distDateLine].filter(Boolean).join('\t\t');
          sections.push(
            (topLine ? `${topLine}\n` : '') +
              `${docData.distributionHeading || block.customHeading || 'অনুলিপি:'}\n` +
              docData.distribution
                .map(
                  (d, i) =>
                    `${toBengaliDigits(i + 1)}। ${d.recipientText}${
                      d.actionNote ? ` — (${d.actionNote})` : ''
                    }।`
                )
                .join('\n')
          );
        }
        break;
      case 'cc_signature':
        if (docData.distribution.length > 0 && sig.designation) {
          sections.push(
            [sig.name ? `(${sig.name})` : '', sig.designation, sig.office]
              .filter(Boolean)
              .join('\n')
          );
        }
        break;
      case 'custom_block':
        if (block.customHeading || block.sampleContent) {
          sections.push(
            [block.customHeading, block.sampleContent]
              .filter(Boolean)
              .join('\n')
          );
        }
        break;
      default:
        break;
    }
  }

  return sections.filter(Boolean).join('\n\n');
}
