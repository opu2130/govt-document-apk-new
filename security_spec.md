# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Identity Ownership (`ownerUid`)**: Every document in `/documents/{docId}`, `/headers/{headerId}`, `/signatures/{sigId}`, `/templates/{templateId}`, and `/knowledge_rules/{ruleId}` MUST have `ownerUid == request.auth.uid` on creation, and `ownerUid` MUST remain immutable during updates. (Legacy documents created prior to the `ownerUid` migration that only have `userId == request.auth.uid` remain accessible exclusively to their original owner and migrate `ownerUid = request.auth.uid` safely on update.)
2. **Email Verification**: All write operations require `request.auth.token.email_verified == true`.
3. **Path Variable Hardening**: Every single-document target operation (`get`, `create`, `update`, `delete`) validates the document ID against `^[a-zA-Z0-9_\-]+$` (1–128 chars) and verifies `data.id == docId`.
4. **Strict Keys & Volumetric Bounds**: All string fields enforce explicit `.size() <= MAX` boundaries matching `firebase-blueprint.json`. No undocumented shadow fields (`hasOnly`) are allowed.
5. **Temporal Integrity**: `createdAt == request.time` on creation; `createdAt == resource.data.createdAt` and `updatedAt == request.time` on update. Clients use `updateDoc` (never overwriting `createdAt`) when updating existing records.
6. **PII & Private Document Isolation**: Only the owner (`resource.data.ownerUid == request.auth.uid` or legacy `resource.data.userId == request.auth.uid`) can `get`, `list`, `update`, or `delete` documents. `allow get` safely handles `resource == null` so clients can check existence prior to create/update without exposing any document data. `allow list` never calls `get()` or `exists()`.

## 2. The "Dirty Dozen" Payloads
1. **Unauthenticated Write**: `auth = null`, creating `/documents/doc_1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth = { uid: 'u1', token: { email_verified: false } }`, creating `/documents/doc_1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: `auth.uid = 'u1'`, `data.ownerUid = 'u2'` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Adding `ghostField: true` to `/documents/doc_1` -> `PERMISSION_DENIED`.
5. **Path ID Poisoning**: Creating `/documents/invalid$id!` -> `PERMISSION_DENIED`.
6. **ID Mismatch**: Path `/documents/doc_1` with `data.id = 'doc_2'` -> `PERMISSION_DENIED`.
7. **Denial of Wallet Oversized String**: `subject` length > 500 chars -> `PERMISSION_DENIED`.
8. **Ownership Transfer on Update**: Updating `ownerUid` from `'u1'` to `'u2'` -> `PERMISSION_DENIED`.
9. **CreatedAt Tampering on Update**: Modifying `createdAt` during an update -> `PERMISSION_DENIED`.
10. **Forged Client Timestamp on Create**: Setting `createdAt` to a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Cross-User PII/Document Read**: User `'u2'` attempting `get` on `/documents/doc_1` owned by `'u1'` -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: User `'u2'` executing an unfiltered `list` query on `/documents` without `where('ownerUid', '==', 'u2')` -> `PERMISSION_DENIED`.
