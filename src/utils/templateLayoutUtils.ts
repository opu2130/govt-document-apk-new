import type React from 'react';
import {
  BlockHorizontalPosition,
  DocumentLayoutStyle,
  DocumentTypeConfig,
  LetterPartType,
  TemplateSectionBlock,
} from '../types';

export interface LetterPartCatalogItem {
  type: LetterPartType;
  labelBn: string;
  descriptionBn: string;
  defaultPosition: BlockHorizontalPosition;
  allowedPositions: { value: BlockHorizontalPosition; labelBn: string }[];
}

export const LETTER_PART_CATALOG: LetterPartCatalogItem[] = [
  {
    type: 'header',
    labelBn: 'অফিস হেডার ব্লক (Office Header)',
    descriptionBn: 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার, মন্ত্রণালয়, অধিদপ্তর ও কার্যালয়ের নাম-ঠিকানা',
    defaultPosition: 'center',
    allowedPositions: [
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
      { value: 'split', labelBn: 'দ্বিমুখী (D.O. বাম-ডান)' },
    ],
  },
  {
    type: 'memo_date',
    labelBn: 'স্মারক নম্বর ও দ্বৈত তারিখ (Memo & Date)',
    descriptionBn: 'স্মারক নম্বর এবং বঙ্গাব্দ ও খ্রিষ্টাব্দ তারিখ সারি',
    defaultPosition: 'split',
    allowedPositions: [
      { value: 'split', labelBn: 'বামে স্মারক · ডানে তারিখ' },
      { value: 'left', labelBn: 'উভয় বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'right', labelBn: 'উভয় ডানে (Right)' },
    ],
  },
  {
    type: 'document_title',
    labelBn: 'পত্রের শিরোনাম (অফিস আদেশ / প্রজ্ঞাপন / নোটিশ)',
    descriptionBn: 'কেন্দ্রীভূত আন্ডারলাইনকৃত শিরোনাম (যেমন: অফিস আদেশ, প্রজ্ঞাপন, পরিপত্র, প্রত্যয়নপত্র)',
    defaultPosition: 'center',
    allowedPositions: [
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
    ],
  },
  {
    type: 'recipient',
    labelBn: 'প্রাপক ব্লক (বরাবর / প্রাপক)',
    descriptionBn: 'পত্রের প্রাপক কর্মকর্তার নাম, পদবি, কার্যালয় ও ঠিকানা',
    defaultPosition: 'left',
    allowedPositions: [
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
    ],
  },
  {
    type: 'subject',
    labelBn: 'বিষয় লাইন (Subject)',
    descriptionBn: 'পত্রের মূল বিষয়বস্তু (বোল্ড)',
    defaultPosition: 'left',
    allowedPositions: [
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
    ],
  },
  {
    type: 'reference',
    labelBn: 'সূত্র লাইন (Reference)',
    descriptionBn: 'পূর্ববর্তী পত্র বা আদেশের স্মারক ও তারিখ',
    defaultPosition: 'left',
    allowedPositions: [
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
    ],
  },
  {
    type: 'salutation',
    labelBn: 'সম্বোধন (Salutation)',
    descriptionBn: 'মহোদয়, / প্রিয় মহোদয়, সম্বোধন লাইন',
    defaultPosition: 'left',
    allowedPositions: [
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
    ],
  },
  {
    type: 'main_body',
    labelBn: 'মূল বক্তব্য ও অনুচ্ছেদসমূহ (Main Body)',
    descriptionBn: 'পত্রের মূল অনুচ্ছেদসমূহ ও দাপ্তরিক বক্তব্য',
    defaultPosition: 'full',
    allowedPositions: [
      { value: 'full', labelBn: 'পূর্ণ প্রস্থ (Justified)' },
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
    ],
  },
  {
    type: 'attachments',
    labelBn: 'সংযুক্তি তালিকা (Attachments)',
    descriptionBn: 'পত্রের সাথে সংযুক্ত নথিপত্রের তালিকা',
    defaultPosition: 'left',
    allowedPositions: [
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
    ],
  },
  {
    type: 'signature',
    labelBn: 'সমাপনী ও স্বাক্ষর ব্লক (Closing & Signature)',
    descriptionBn: 'আপনার অনুগত ও স্বাক্ষরকারী কর্মকর্তার নাম, পদবি, কার্যালয়, ফোন, ইমেইল',
    defaultPosition: 'right',
    allowedPositions: [
      { value: 'right', labelBn: 'ডানে (Right)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'left', labelBn: 'বামে (Left)' },
    ],
  },
  {
    type: 'distribution',
    labelBn: 'অনুলিপি ও বিতরণ তালিকা (Copy / Distribution)',
    descriptionBn: 'স্মারকসহ অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে তালিকা',
    defaultPosition: 'full',
    allowedPositions: [
      { value: 'full', labelBn: 'পূর্ণ প্রস্থ (Full Width)' },
      { value: 'left', labelBn: 'বামে (Left)' },
    ],
  },
  {
    type: 'cc_signature',
    labelBn: 'অনুলিপির নিচে স্বাক্ষর ব্লক (Secondary CC Signature)',
    descriptionBn: 'বিতরণ তালিকার নিচে পুনরায় স্বাক্ষরকারীর নাম ও পদবি',
    defaultPosition: 'right',
    allowedPositions: [
      { value: 'right', labelBn: 'ডানে (Right)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'left', labelBn: 'বামে (Left)' },
    ],
  },
  {
    type: 'custom_block',
    labelBn: 'কাস্টম অংশ / বিশেষ ব্লক (Custom Section)',
    descriptionBn: 'যেকোনো অতিরিক্ত অংশ (যেমন: দৃষ্টি আকর্ষণ, গোপনীয়, সিলমোহর বা বিশেষ নির্দেশনা)',
    defaultPosition: 'left',
    allowedPositions: [
      { value: 'left', labelBn: 'বামে (Left)' },
      { value: 'center', labelBn: 'মাঝখানে (Center)' },
      { value: 'right', labelBn: 'ডানে (Right)' },
      { value: 'full', labelBn: 'পূর্ণ প্রস্থ (Full)' },
    ],
  },
];

export function getCenteredTitleForLayout(
  layoutStyle: DocumentLayoutStyle,
  templateNameBn?: string
): string {
  switch (layoutStyle) {
    case 'office_order':
      return templateNameBn || 'অফিস আদেশ';
    case 'notification':
      return 'প্রজ্ঞাপন';
    case 'circular':
      return 'পরিপত্র';
    case 'meeting_notice':
      return 'সভার নোটিশ';
    case 'meeting_minutes':
      return 'সভার কার্যবিবরণী';
    case 'certificate':
      return templateNameBn || 'প্রত্যয়নপত্র';
    default:
      return templateNameBn || 'সরকারি পত্র';
  }
}

export function getDefaultTemplateBlocks(
  tpl: Partial<DocumentTypeConfig> & { layoutStyle: DocumentLayoutStyle }
): TemplateSectionBlock[] {
  const style = tpl.layoutStyle || 'official_letter';
  const hasCenteredTitle = [
    'office_order',
    'notification',
    'circular',
    'meeting_notice',
    'meeting_minutes',
    'certificate',
  ].includes(style);

  const isDoLetter = style === 'do_letter';

  const rawBlocks: Omit<TemplateSectionBlock, 'order'>[] = [
    {
      id: 'blk_header',
      type: 'header',
      labelBn: 'অফিস হেডার ব্লক (Office Header)',
      enabled: true,
      position: isDoLetter ? 'split' : 'center',
    },
    {
      id: 'blk_memo_date',
      type: 'memo_date',
      labelBn: 'স্মারক নম্বর ও দ্বৈত তারিখ (Memo & Date)',
      enabled: true,
      position: 'split',
      swapSplitSides: false,
    },
  ];

  if (hasCenteredTitle) {
    rawBlocks.push({
      id: 'blk_document_title',
      type: 'document_title',
      labelBn: 'পত্রের শিরোনাম (Title Heading)',
      enabled: true,
      position: 'center',
      customHeading: getCenteredTitleForLayout(style, tpl.nameBn),
    });
  }

  // For standard official letter, recipient goes near top before subject
  if (!isDoLetter && (tpl.requiresRecipient ?? style === 'official_letter')) {
    rawBlocks.push({
      id: 'blk_recipient',
      type: 'recipient',
      labelBn: 'প্রাপক ব্লক (বরাবর)',
      enabled: true,
      position: 'left',
      customHeading: 'প্রাপক:',
    });
  }

  if (tpl.requiresSubject ?? style !== 'notification') {
    rawBlocks.push({
      id: 'blk_subject',
      type: 'subject',
      labelBn: 'বিষয় লাইন (Subject)',
      enabled: true,
      position: 'left',
      customHeading: 'বিষয়:',
      sampleContent: tpl.sampleSubject || `${tpl.nameBn || 'দাপ্তরিক'} সংক্রান্ত।`,
    });
  }

  rawBlocks.push({
    id: 'blk_reference',
    type: 'reference',
    labelBn: 'সূত্র লাইন (Reference)',
    enabled: Boolean(tpl.requiresReference || style === 'official_letter'),
    position: 'left',
    customHeading: 'সূত্র:',
  });

  if (tpl.requiresSalutation ?? (style === 'official_letter' || isDoLetter)) {
    rawBlocks.push({
      id: 'blk_salutation',
      type: 'salutation',
      labelBn: 'সম্বোধন (Salutation)',
      enabled: true,
      position: 'left',
      sampleContent:
        tpl.defaultSalutation || (isDoLetter ? 'প্রিয় মহোদয়,' : 'মহোদয়,'),
    });
  }

  rawBlocks.push(
    {
      id: 'blk_main_body',
      type: 'main_body',
      labelBn: 'মূল বক্তব্য ও অনুচ্ছেদসমূহ (Main Body)',
      enabled: true,
      position: 'full',
      sampleContent:
        tpl.sampleBodyPrompt ||
        'উপর্যুক্ত বিষয়ের পরিপ্রেক্ষিতে সচিবালয় নির্দেশমালা মোতাবেক দাপ্তরিক মূল বক্তব্য ও নির্দেশনাসমূহ অনুচ্ছেদ আকারে এখানে উপস্থাপিত হবে।',
    },
    {
      id: 'blk_attachments',
      type: 'attachments',
      labelBn: 'সংযুক্তি তালিকা (Attachments)',
      enabled: style === 'official_letter',
      position: 'left',
      customHeading: 'সংযুক্তি:',
    },
    {
      id: 'blk_signature',
      type: 'signature',
      labelBn: 'সমাপনী ও স্বাক্ষর ব্লক (Signature)',
      enabled: true,
      position: 'right',
      sampleContent:
        tpl.defaultClosing !== undefined
          ? tpl.defaultClosing
          : style === 'official_letter'
          ? 'আপনার অনুগত,'
          : isDoLetter
          ? 'আপনার বিশ্বস্ত,'
          : '',
    }
  );

  // For D.O. Letter, recipient goes on bottom-left after signature
  if (isDoLetter) {
    rawBlocks.push({
      id: 'blk_recipient',
      type: 'recipient',
      labelBn: 'প্রাপক ব্লক (নিচে বামে - D.O.)',
      enabled: true,
      position: 'left',
      customHeading: 'প্রাপক:',
    });
  }

  rawBlocks.push(
    {
      id: 'blk_distribution',
      type: 'distribution',
      labelBn: 'অনুলিপি ও বিতরণ তালিকা (Distribution)',
      enabled: !isDoLetter,
      position: 'full',
      customHeading:
        tpl.defaultDistributionHeading ||
        'অনুলিপি সদয় অবগতি ও প্রয়োজনীয় ব্যবস্থা গ্রহণার্থে প্রেরণ করা হলো:',
    },
    {
      id: 'blk_cc_signature',
      type: 'cc_signature',
      labelBn: 'অনুলিপির নিচে স্বাক্ষর ব্লক (CC Signature)',
      enabled: !isDoLetter,
      position: 'right',
    }
  );

  return rawBlocks.map((b, idx) => ({
    ...b,
    order: idx,
  }));
}

export function getEffectiveTemplateBlocks(
  blockLayout: TemplateSectionBlock[] | undefined,
  fallbackSource: Partial<DocumentTypeConfig> & { layoutStyle: DocumentLayoutStyle }
): TemplateSectionBlock[] {
  if (Array.isArray(blockLayout) && blockLayout.length > 0) {
    return [...blockLayout]
      .sort((a, b) => a.order - b.order)
      .map((b, i) => ({ ...b, order: i }));
  }
  return getDefaultTemplateBlocks(fallbackSource);
}

export function hasCustomPositionOrSize(block: TemplateSectionBlock): boolean {
  return Boolean(
    (block.widthPercent !== undefined && block.widthPercent !== 100) ||
      (block.fontSizePt !== undefined && block.fontSizePt !== 11.5) ||
      (block.minHeightPx !== undefined && block.minHeightPx > 0)
  );
}

export function getBlockContainerStyle(
  block: TemplateSectionBlock
): React.CSSProperties {
  const widthPct =
    block.widthPercent !== undefined &&
    block.widthPercent >= 30 &&
    block.widthPercent <= 100
      ? block.widthPercent
      : 100;

  const isNarrow = widthPct < 100;
  let marginLeft: string | undefined;
  let marginRight: string | undefined;

  if (isNarrow) {
    if (block.position === 'center') {
      marginLeft = 'auto';
      marginRight = 'auto';
    } else if (block.position === 'right') {
      marginLeft = 'auto';
      marginRight = '0px';
    } else {
      marginLeft = '0px';
      marginRight = 'auto';
    }
  }

  return {
    width: `${widthPct}%`,
    marginLeft,
    marginRight,
    fontSize: block.fontSizePt ? `${block.fontSizePt}pt` : undefined,
    minHeight:
      block.minHeightPx && block.minHeightPx > 24
        ? `${block.minHeightPx}px`
        : undefined,
  };
}

export const LAYOUT_STYLE_METADATA: Record<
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

export function getEffectiveBlueprintSteps(
  tpl: DocumentTypeConfig
): import('../types').FormatBlueprintStep[] {
  if (tpl.formatBlueprintSteps && tpl.formatBlueprintSteps.length > 0) {
    return tpl.formatBlueprintSteps;
  }
  return LAYOUT_STYLE_METADATA[tpl.layoutStyle]?.structuralSteps || [];
}

/**
 * Deterministically compiles step-by-step blueprint rules into ordered TemplateSectionBlock[]
 * so users can immediately generate an A4 preview letter from their edited blueprint rules
 * (or fallback seamlessly if AI is unreachable).
 */
export function compileBlueprintStepsToBlocks(
  tpl: DocumentTypeConfig,
  steps: import('../types').FormatBlueprintStep[]
): TemplateSectionBlock[] {
  const baseBlocks = getDefaultTemplateBlocks(tpl);
  if (!steps || steps.length === 0) return baseBlocks;

  const findPositionHint = (
    text: string,
    defaultPos: BlockHorizontalPosition
  ): BlockHorizontalPosition => {
    const t = text.toLowerCase();
    if (
      (t.includes('বাম') && t.includes('ডান')) ||
      t.includes('উভয় পাশে') ||
      t.includes('দ্বিমুখী')
    ) {
      return 'split';
    }
    if (
      t.includes('কেন্দ্র') ||
      t.includes('মাঝখানে') ||
      t.includes('মাঝে') ||
      t.includes('center')
    ) {
      return 'center';
    }
    if (t.includes('ডান') || t.includes('right')) {
      return 'right';
    }
    if (t.includes('বাম') || t.includes('left')) {
      return 'left';
    }
    return defaultPos;
  };

  const matchedBlocks: TemplateSectionBlock[] = [];
  const usedTypes = new Set<LetterPartType>();

  const pushTypeFromBase = (
    type: LetterPartType,
    stepTitle: string,
    stepDetail: string
  ) => {
    if (usedTypes.has(type)) return;
    usedTypes.add(type);
    const existing = baseBlocks.find((b) => b.type === type);
    const combinedText = `${stepTitle} ${stepDetail}`;
    const defaultPos =
      existing?.position ||
      LETTER_PART_CATALOG.find((c) => c.type === type)?.defaultPosition ||
      'left';
    const inferredPos =
      type === 'main_body' || type === 'distribution'
        ? 'full'
        : type === 'memo_date'
        ? 'split'
        : findPositionHint(combinedText, defaultPos);

    matchedBlocks.push({
      id: existing?.id || `blk_${type}_${Date.now()}_${matchedBlocks.length}`,
      type,
      labelBn:
        existing?.labelBn ||
        LETTER_PART_CATALOG.find((c) => c.type === type)?.labelBn ||
        stepTitle,
      enabled: true,
      order: matchedBlocks.length,
      position: inferredPos,
      widthPercent: existing?.widthPercent ?? 100,
      fontSizePt:
        existing?.fontSizePt ?? (type === 'document_title' ? 13.5 : 11.5),
      customHeading: existing?.customHeading,
      sampleContent:
        type === 'main_body' && stepDetail.length > 20
          ? tpl.sampleBodyPrompt || stepDetail
          : existing?.sampleContent,
    });
  };

  for (const step of steps) {
    const combined = `${step.title} ${step.detail}`.toLowerCase();
    let matchedAny = false;

    if (
      combined.includes('হেডার') ||
      combined.includes('শীর্ষভাগ') ||
      combined.includes('header') ||
      combined.includes('মন্ত্রণালয়')
    ) {
      pushTypeFromBase('header', step.title, step.detail);
      matchedAny = true;
    }
    if (
      combined.includes('স্মারক') ||
      combined.includes('তারিখ') ||
      combined.includes('memo') ||
      combined.includes('প্রজ্ঞাপন নম্বর')
    ) {
      pushTypeFromBase('memo_date', step.title, step.detail);
      matchedAny = true;
    }
    if (
      combined.includes('শিরোনাম') ||
      combined.includes('অফিস আদেশ') ||
      combined.includes('প্রজ্ঞাপন') ||
      combined.includes('পরিপত্র') ||
      combined.includes('প্রত্যয়নপত্র') ||
      combined.includes('নোটিশ') ||
      combined.includes('কার্যবিবরণী')
    ) {
      if (tpl.layoutStyle !== 'official_letter' || combined.includes('শিরোনাম')) {
        pushTypeFromBase('document_title', step.title, step.detail);
        matchedAny = true;
      }
    }
    if (
      (combined.includes('প্রাপক') ||
        combined.includes('বরাবর') ||
        combined.includes('recipient')) &&
      !combined.includes('প্রাপক বা সম্বোধন থাকে না') &&
      !combined.includes('প্রাপক বা সম্বোধন ব্লক থাকে না')
    ) {
      pushTypeFromBase('recipient', step.title, step.detail);
      matchedAny = true;
    }
    if (combined.includes('বিষয়') || combined.includes('subject')) {
      pushTypeFromBase('subject', step.title, step.detail);
      matchedAny = true;
    }
    if (combined.includes('সূত্র') || combined.includes('reference')) {
      pushTypeFromBase('reference', step.title, step.detail);
      matchedAny = true;
    }
    if (
      (combined.includes('সম্বোধন') ||
        combined.includes('মহোদয়') ||
        combined.includes('salutation')) &&
      !combined.includes('সম্বোধন থাকে না')
    ) {
      pushTypeFromBase('salutation', step.title, step.detail);
      matchedAny = true;
    }
    if (
      combined.includes('মূল বক্তব্য') ||
      combined.includes('অনুচ্ছেদ') ||
      combined.includes('আলোচ্যসূচি') ||
      combined.includes('সিদ্ধান্ত') ||
      combined.includes('প্রত্যয়নকৃত বিবরণ') ||
      combined.includes('ঘোষণা') ||
      combined.includes('নির্দেশনা')
    ) {
      pushTypeFromBase('main_body', step.title, step.detail);
      matchedAny = true;
    }
    if (combined.includes('সংযুক্তি') || combined.includes('attachment')) {
      pushTypeFromBase('attachments', step.title, step.detail);
      matchedAny = true;
    }
    if (
      combined.includes('স্বাক্ষর') ||
      combined.includes('সমাপনী') ||
      combined.includes('আপনার অনুগত') ||
      combined.includes('আপনার বিশ্বস্ত') ||
      combined.includes('signature')
    ) {
      pushTypeFromBase('signature', step.title, step.detail);
      matchedAny = true;
    }
    if (
      combined.includes('অনুলিপি') ||
      combined.includes('বিতরণ') ||
      combined.includes('distribution')
    ) {
      pushTypeFromBase('distribution', step.title, step.detail);
      pushTypeFromBase('cc_signature', step.title, step.detail);
      matchedAny = true;
    }

    if (!matchedAny && (step.title.trim() || step.detail.trim())) {
      matchedBlocks.push({
        id: `blk_custom_bp_${Date.now()}_${matchedBlocks.length}`,
        type: 'custom_block',
        labelBn: step.title.trim() || `ধাপ ${step.step}`,
        enabled: true,
        order: matchedBlocks.length,
        position: findPositionHint(`${step.title} ${step.detail}`, 'left'),
        widthPercent: 100,
        fontSizePt: 11.5,
        customHeading: step.title.trim(),
        sampleContent: step.detail.trim(),
      });
    }
  }

  if (matchedBlocks.length === 0) {
    return baseBlocks;
  }

  return matchedBlocks.map((b, idx) => ({
    ...b,
    order: idx,
  }));
}

export const HEADER_ADDRESS_BLANK_LINES_COUNT = 10;

/**
 * Splits officeAddress into an array of exact length 10 (10 blank/editable lines)
 * for editing the default or custom office header address.
 */
export function getHeaderAddressLines10(officeAddress?: string): string[] {
  const rawLines = (officeAddress || '').split('\n');
  return Array.from(
    { length: HEADER_ADDRESS_BLANK_LINES_COUNT },
    (_, idx) => rawLines[idx] ?? ''
  );
}

/**
 * Updates a single line (0..9) among the 10 address lines and returns the newline-joined string.
 */
export function setHeaderAddressLineAt(
  officeAddress: string | undefined,
  lineIndex: number,
  value: string
): string {
  const lines = getHeaderAddressLines10(officeAddress);
  if (lineIndex >= 0 && lineIndex < HEADER_ADDRESS_BLANK_LINES_COUNT) {
    lines[lineIndex] = value;
  }
  return lines.join('\n');
}

/**
 * Returns non-empty address lines to render cleanly in A4 previews, cards, and DOCX exports.
 */
export function getRenderableHeaderAddressLines(
  officeAddress?: string
): string[] {
  if (!officeAddress) return [];
  return officeAddress
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}




