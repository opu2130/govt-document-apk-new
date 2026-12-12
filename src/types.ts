export type DocumentLayoutStyle =
  | 'official_letter'
  | 'office_order'
  | 'notification'
  | 'circular'
  | 'do_letter'
  | 'meeting_notice'
  | 'meeting_minutes'
  | 'certificate';

export type DocumentCategoryCode =
  | 'A_GENERAL_CORRESPONDENCE'
  | 'B_ADMINISTRATIVE_ORDERS'
  | 'C_MEETINGS_EVENTS'
  | 'D_FINANCIAL_ADMIN'
  | 'E_PERSONNEL_HR'
  | 'F_HEALTH_SECTOR'
  | 'G_OTHER_CUSTOM';

export type LetterPartType =
  | 'header'
  | 'memo_date'
  | 'document_title'
  | 'recipient'
  | 'subject'
  | 'reference'
  | 'salutation'
  | 'main_body'
  | 'attachments'
  | 'signature'
  | 'distribution'
  | 'cc_signature'
  | 'custom_block';

export type BlockHorizontalPosition = 'left' | 'center' | 'right' | 'full' | 'split';

export interface TemplateSectionBlock {
  id: string;
  type: LetterPartType;
  labelBn: string;
  enabled: boolean;
  order: number;
  position: BlockHorizontalPosition;
  customHeading?: string;
  sampleContent?: string;
  swapSplitSides?: boolean;
  widthPercent?: number;
  minHeightPx?: number;
  offsetX?: number;
  offsetY?: number;
  fontSizePt?: number;
  sampleFields?: Record<string, string>;
}

export interface FormatBlueprintStep {
  step: string;
  title: string;
  detail: string;
}

export interface DocumentTypeConfig {
  id: string;
  nameBn: string;
  nameEn: string;
  category: DocumentCategoryCode;
  categoryNameBn: string;
  description: string;
  layoutStyle: DocumentLayoutStyle;
  requiresRecipient: boolean;
  allowsMultipleRecipients: boolean;
  requiresSubject: boolean;
  requiresReference: boolean;
  requiresSalutation: boolean;
  defaultSalutation: string;
  defaultClosing: string;
  defaultDistributionHeading: string;
  mandatoryFields: string[];
  optionalFields: string[];
  draftingRules: string;
  sampleSubject: string;
  sampleBodyPrompt: string;
  isActive: boolean;
  isCustom?: boolean;
  blockLayout?: TemplateSectionBlock[];
  isFormatLocked?: boolean;
  formatBlueprintSteps?: FormatBlueprintStep[];
  finalizedMethod?: 'blueprint' | 'image' | 'alt_upload';
  finalizedSummaryBn?: string;
  finalizedReferenceImageName?: string;
  finalizedAt?: string;
}

export interface OfficeHeaderProfile {
  id: string;
  ownerUid?: string;
  userId?: string;
  profileName: string;
  countryName: string;
  ministry: string;
  division: string;
  directorate: string;
  department: string;
  officeName: string;
  officeAddress: string;
  phone: string;
  email: string;
  website: string;
  memoPrefix: string;
  logoDataUrl?: string;
  defaultLanguage?: 'bn' | 'en';
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecipientEntry {
  id: string;
  name: string;
  designation: string;
  office: string;
  address: string;
  additionalDetails: string;
}

export interface DistributionEntry {
  id: string;
  recipientText: string;
  actionNote: string;
}

export type SyncStatus = 'local_only' | 'synced' | 'pending' | 'failed';

export interface SignatureProfile {
  id: string;
  ownerUid?: string;
  userId?: string;
  name: string;
  designation: string;
  office: string;
  phone: string;
  email: string;
  signatureImageDataUrl?: string;
  authorizeSignatureImage?: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersionSnapshot {
  id: string;
  timestamp: string;
  label: string;
  subject: string;
  reference: string;
  mainBody: string[];
  closing: string;
}

export interface GeneratedDocumentData {
  id: string;
  ownerUid?: string;
  userId?: string;
  title: string;
  category: DocumentCategoryCode;
  documentTypeId: string;
  documentTypeName: string;
  layoutStyle: DocumentLayoutStyle;
  status: 'draft' | 'final';
  language: 'bn' | 'en';
  header: OfficeHeaderProfile;
  memoNumber: string;
  dateBn: string;
  dateEn: string;
  recipients: RecipientEntry[];
  subject: string;
  reference: string;
  salutation: string;
  mainBody: string[];
  closing: string;
  signature: SignatureProfile;
  distributionHeading: string;
  distributionMemoText?: string;
  distributionDateText?: string;
  distribution: DistributionEntry[];
  attachments: string[];
  missingInformation: string[];
  validationWarnings: string[];
  appliedRules: string[];
  rawVoiceTranscripts?: Record<string, string>;
  versionHistory: DocumentVersionSnapshot[];
  blockLayout?: TemplateSectionBlock[];
  isFormatLocked?: boolean;
  banglaFont?: string;
  englishFont?: string;
  syncedToCloud?: boolean;
  syncStatus?: SyncStatus;
  lastSyncError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecretariatKnowledgeRule {
  id: string;
  ownerUid?: string;
  userId?: string;
  instructionNumber: string;
  title: string;
  category: string;
  sourceTitle: string;
  publicationDate?: string;
  effectiveDate: string;
  version: string;
  content: string;
  applicableDocumentTypes: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  defaultHeaderId: string;
  defaultSignatureId: string;
  defaultLanguage: 'bn' | 'en';
  defaultDateFormat: 'both' | 'bn_only' | 'en_only';
  autoInsertCurrentDate: boolean;
  fontFamily: string;
  banglaFont?: string;
  englishFont?: string;
  isFontLockedAsDefault?: boolean;
  fontSizePt: number;
  voiceEnginePreference: 'browser_with_gemini_fallback' | 'gemini_multimodal_only';
  cloudSyncEnabled: boolean;
  autoSaveDrafts: boolean;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  namingConvention: 'memo_subject' | 'type_date_subject';
}

export interface OcrConvertedLetterResult {
  rawOcrText: string;
  detectedLanguage: 'bn' | 'en';
  detectedDocumentTypeName: string;
  layoutStyle: DocumentLayoutStyle;
  header: {
    countryName: string;
    ministry: string;
    division: string;
    directorate: string;
    department: string;
    officeName: string;
    officeAddress: string;
    phone: string;
    email: string;
    website: string;
  };
  memoNumber: string;
  dateBn: string;
  dateEn: string;
  recipients: Omit<RecipientEntry, 'id'>[];
  subject: string;
  reference: string;
  salutation: string;
  mainBody: string[];
  closing: string;
  signature: {
    name: string;
    designation: string;
    office: string;
    phone: string;
    email: string;
  };
  attachments: string[];
  distributionHeading: string;
  distribution: Omit<DistributionEntry, 'id'>[];
  suggestedReplyReference: string;
  suggestedReplySubject: string;
  keyPointsSummary: string[];
  extractedFromFormat?: string;
  modelUsed?: string;
}

export interface ReplyLetterPrefill {
  id: string;
  subject: string;
  reference: string;
  recipients: RecipientEntry[];
  bodySeed: string;
  sourceSummaryText: string;
  sourceTitle: string;
  sourceMemoNumber?: string;
  sourceDate?: string;
}

