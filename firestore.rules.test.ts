/**
 * Phase 0: Payload-First Security TDD & Functional Verification Suite for Firestore Rules
 * Verifies all 12 "Dirty Dozen" attack payloads return PERMISSION_DENIED and all 8 functional scenarios pass.
 */

export interface RuleEvalContext {
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  docId: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  existing?: Record<string, unknown> | null;
  incoming?: Record<string, unknown> | null;
  queryFilter?: { field: 'ownerUid' | 'userId'; value: string } | null;
  requestTime: string;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const isValidId = (id: unknown): boolean =>
  typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_REGEX.test(id);

const DOC_REQUIRED_KEYS = [
  'id',
  'ownerUid',
  'title',
  'category',
  'documentTypeId',
  'documentTypeName',
  'status',
  'memoNumber',
  'dateBn',
  'dateEn',
  'subject',
  'reference',
  'contentPayload',
  'createdAt',
  'updatedAt',
];

const DOC_ALLOWED_KEYS = [...DOC_REQUIRED_KEYS, 'userId'];

const DOC_MUTABLE_KEYS = new Set([
  'title',
  'category',
  'documentTypeId',
  'documentTypeName',
  'status',
  'memoNumber',
  'dateBn',
  'dateEn',
  'subject',
  'reference',
  'contentPayload',
  'updatedAt',
]);

function isValidGovernmentDocument(
  data: Record<string, unknown>,
  authUid: string
): boolean {
  const keys = Object.keys(data);
  if (!DOC_REQUIRED_KEYS.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => DOC_ALLOWED_KEYS.includes(k))) return false;
  if (!isValidId(data.id) || !isValidId(data.ownerUid)) return false;
  if (data.ownerUid !== authUid) return false;
  if ('userId' in data && data.userId !== authUid) return false;
  if (typeof data.title !== 'string' || data.title.length > 300) return false;
  if (typeof data.category !== 'string' || data.category.length > 100) return false;
  if (typeof data.documentTypeId !== 'string' || data.documentTypeId.length > 100) return false;
  if (typeof data.documentTypeName !== 'string' || data.documentTypeName.length > 150) return false;
  if (data.status !== 'draft' && data.status !== 'final') return false;
  if (typeof data.memoNumber !== 'string' || data.memoNumber.length > 150) return false;
  if (typeof data.dateBn !== 'string' || data.dateBn.length > 100) return false;
  if (typeof data.dateEn !== 'string' || data.dateEn.length > 100) return false;
  if (typeof data.subject !== 'string' || data.subject.length > 500) return false;
  if (typeof data.reference !== 'string' || data.reference.length > 500) return false;
  if (typeof data.contentPayload !== 'string' || data.contentPayload.length > 150000) return false;
  if (typeof data.createdAt !== 'string' || typeof data.updatedAt !== 'string') return false;
  return true;
}

function isOwnerData(data: Record<string, unknown>, uid: string): boolean {
  return (
    ('ownerUid' in data && data.ownerUid === uid) ||
    ('userId' in data && data.userId === uid)
  );
}

/**
 * Mirrors exact boolean logic of /documents/{docId} in firestore.rules
 */
export function evaluateDocumentRule(ctx: RuleEvalContext): 'ALLOW' | 'PERMISSION_DENIED' {
  const isSignedIn = ctx.auth !== null;
  const isVerifiedUser = isSignedIn && ctx.auth?.email_verified === true;

  if (ctx.operation === 'get') {
    if (!isSignedIn || !isValidId(ctx.docId)) return 'PERMISSION_DENIED';
    if (!ctx.existing) return 'ALLOW';
    return isOwnerData(ctx.existing, ctx.auth!.uid) ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (ctx.operation === 'list') {
    if (!isSignedIn || !ctx.queryFilter) return 'PERMISSION_DENIED';
    if (ctx.queryFilter.field === 'ownerUid' && ctx.queryFilter.value === ctx.auth!.uid) {
      return 'ALLOW';
    }
    if (ctx.queryFilter.field === 'userId' && ctx.queryFilter.value === ctx.auth!.uid) {
      return 'ALLOW';
    }
    return 'PERMISSION_DENIED';
  }

  if (ctx.operation === 'create') {
    if (!isVerifiedUser || !isValidId(ctx.docId) || !ctx.incoming) return 'PERMISSION_DENIED';
    if (ctx.incoming.id !== ctx.docId) return 'PERMISSION_DENIED';
    if (!isValidGovernmentDocument(ctx.incoming, ctx.auth!.uid)) return 'PERMISSION_DENIED';
    if (ctx.incoming.createdAt !== ctx.requestTime) return 'PERMISSION_DENIED';
    if (ctx.incoming.updatedAt !== ctx.requestTime) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (ctx.operation === 'update') {
    if (!isVerifiedUser || !isValidId(ctx.docId) || !ctx.existing || !ctx.incoming) {
      return 'PERMISSION_DENIED';
    }
    if (!isValidGovernmentDocument(ctx.incoming, ctx.auth!.uid)) return 'PERMISSION_DENIED';
    if (ctx.incoming.id !== ctx.existing.id) return 'PERMISSION_DENIED';
    if (!isOwnerData(ctx.existing, ctx.auth!.uid)) return 'PERMISSION_DENIED';
    if (ctx.incoming.createdAt !== ctx.existing.createdAt) return 'PERMISSION_DENIED';
    if (ctx.incoming.updatedAt !== ctx.requestTime) return 'PERMISSION_DENIED';

    const existingOwnerMatches =
      'ownerUid' in ctx.existing
        ? ctx.incoming.ownerUid === ctx.existing.ownerUid
        : ctx.existing.userId === ctx.auth!.uid && ctx.incoming.ownerUid === ctx.auth!.uid;
    if (!existingOwnerMatches) return 'PERMISSION_DENIED';

    const affectedKeys = new Set<string>();
    const allKeys = new Set([...Object.keys(ctx.existing), ...Object.keys(ctx.incoming)]);
    allKeys.forEach((k) => {
      if (ctx.existing![k] !== ctx.incoming![k]) affectedKeys.add(k);
    });

    const isLegacyMigration = !('ownerUid' in ctx.existing) && ctx.existing.userId === ctx.auth!.uid;
    for (const key of affectedKeys) {
      if (DOC_MUTABLE_KEYS.has(key)) continue;
      if (isLegacyMigration && key === 'ownerUid') continue;
      return 'PERMISSION_DENIED';
    }
    return 'ALLOW';
  }

  if (ctx.operation === 'delete') {
    if (!isVerifiedUser || !isValidId(ctx.docId) || !ctx.existing) return 'PERMISSION_DENIED';
    return isOwnerData(ctx.existing, ctx.auth!.uid) ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  return 'PERMISSION_DENIED';
}

const T1 = '2026-11-27T10:00:00Z';
const T2 = '2026-11-27T10:05:00Z';

const validDoc = (uid: string, docId = 'doc_1', createdAt = T1, updatedAt = T1) => ({
  id: docId,
  ownerUid: uid,
  title: 'সরকারি পত্র',
  category: 'A_GENERAL_CORRESPONDENCE',
  documentTypeId: 'gov_letter',
  documentTypeName: 'সরকারি পত্র',
  status: 'draft',
  memoNumber: '৪৫.০১.০০০',
  dateBn: '১২ অগ্রহায়ণ ১৪৩৩ বঙ্গাব্দ',
  dateEn: '২৭ নভেম্বর ২০২৬ খ্রি.',
  subject: 'জরুরি সরঞ্জাম সরবরাহ প্রসঙ্গে',
  reference: '',
  contentPayload: '{"mainBody":["নমুনা বক্তব্য"]}',
  createdAt,
  updatedAt,
});

export function runSecurityRuleTests(): { passed: number; failed: number; failures: string[] } {
  const cases: Array<{ name: string; ctx: RuleEvalContext; expected: 'ALLOW' | 'PERMISSION_DENIED' }> = [
    // Dirty Dozen (12 attack payloads)
    {
      name: '1. Unauthenticated Write',
      ctx: { auth: null, docId: 'doc_1', operation: 'create', incoming: validDoc('u1'), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '2. Unverified Email Write',
      ctx: { auth: { uid: 'u1', email_verified: false }, docId: 'doc_1', operation: 'create', incoming: validDoc('u1'), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '3. Identity Spoofing on Create',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'create', incoming: validDoc('u2'), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '4. Shadow Field Injection',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'create', incoming: { ...validDoc('u1'), ghostField: true }, requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '5. Path ID Poisoning',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'invalid$id!', operation: 'create', incoming: validDoc('u1', 'invalid$id!'), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '6. ID Mismatch Between Path and Payload',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'create', incoming: validDoc('u1', 'doc_2'), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '7. Denial of Wallet Oversized String',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'create', incoming: { ...validDoc('u1'), subject: 'x'.repeat(1000) }, requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '8. Ownership Transfer on Update',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'update', existing: validDoc('u1'), incoming: validDoc('u2', 'doc_1', T1, T2), requestTime: T2 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '9. CreatedAt Tampering on Update',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'update', existing: validDoc('u1'), incoming: validDoc('u1', 'doc_1', T2, T2), requestTime: T2 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '10. Forged Client Timestamp on Create',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'create', incoming: validDoc('u1', 'doc_1', '1999-01-01T00:00:00Z', T1), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '11. Cross-User Document Read',
      ctx: { auth: { uid: 'u2', email_verified: true }, docId: 'doc_1', operation: 'get', existing: validDoc('u1'), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '12. Blanket List Scraping Without Owner Filter',
      ctx: { auth: { uid: 'u2', email_verified: true }, docId: '*', operation: 'list', queryFilter: null, requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
    // Functional Scenarios (Required 1-7)
    {
      name: 'Scenario 1 & 2: Authenticated user creates new document',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'create', incoming: validDoc('u1'), requestTime: T1 },
      expected: 'ALLOW',
    },
    {
      name: 'Scenario 2b: Authenticated user checks non-existent doc before create (get null)',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_new', operation: 'get', existing: null, requestTime: T1 },
      expected: 'ALLOW',
    },
    {
      name: 'Scenario 3: Authenticated user lists own documents by ownerUid',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: '*', operation: 'list', queryFilter: { field: 'ownerUid', value: 'u1' }, requestTime: T1 },
      expected: 'ALLOW',
    },
    {
      name: 'Scenario 4: Owner updates own document preserving createdAt',
      ctx: {
        auth: { uid: 'u1', email_verified: true },
        docId: 'doc_1',
        operation: 'update',
        existing: validDoc('u1', 'doc_1', T1, T1),
        incoming: { ...validDoc('u1', 'doc_1', T1, T2), status: 'final', title: 'হালনাগাদ পত্র' },
        requestTime: T2,
      },
      expected: 'ALLOW',
    },
    {
      name: 'Scenario 4b: Owner migrates legacy userId doc to ownerUid on update',
      ctx: {
        auth: { uid: 'u1', email_verified: true },
        docId: 'doc_legacy',
        operation: 'update',
        existing: (() => {
          const d: Record<string, unknown> = validDoc('u1', 'doc_legacy', T1, T1);
          delete d.ownerUid;
          d.userId = 'u1';
          return d;
        })(),
        incoming: { ...validDoc('u1', 'doc_legacy', T1, T2), userId: 'u1', status: 'final' },
        requestTime: T2,
      },
      expected: 'ALLOW',
    },
    {
      name: 'Scenario 5: Owner deletes own document',
      ctx: { auth: { uid: 'u1', email_verified: true }, docId: 'doc_1', operation: 'delete', existing: validDoc('u1'), requestTime: T2 },
      expected: 'ALLOW',
    },
    {
      name: 'Scenario 6: Second user cannot update or delete first user document',
      ctx: { auth: { uid: 'u2', email_verified: true }, docId: 'doc_1', operation: 'delete', existing: validDoc('u1'), requestTime: T2 },
      expected: 'PERMISSION_DENIED',
    },
    {
      name: 'Scenario 7: Unauthenticated user cannot read private document',
      ctx: { auth: null, docId: 'doc_1', operation: 'get', existing: validDoc('u1'), requestTime: T1 },
      expected: 'PERMISSION_DENIED',
    },
  ];

  let passed = 0;
  let failed = 0;
  const failures: string[] = [];

  for (const c of cases) {
    const actual = evaluateDocumentRule(c.ctx);
    if (actual === c.expected) {
      passed++;
    } else {
      failed++;
      failures.push(`${c.name}: expected ${c.expected}, got ${actual}`);
    }
  }
  return { passed, failed, failures };
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('firestore.rules.test.ts')) {
  const result = runSecurityRuleTests();
  console.log(`Firestore Rules Security & Functional Tests: ${result.passed} passed, ${result.failed} failed`);
  if (result.failed > 0) {
    result.failures.forEach((f) => console.error('FAIL:', f));
    process.exit(1);
  }
}
