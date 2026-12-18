# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default-Deny Global Safety Net**: All unmatched paths (`/{document=**}`) are strictly denied (`allow read, write: if false;`).
2. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) validates document IDs via `isValidDocId(id)` (`id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-@.+]+$')`).
3. **Participant Registry Integrity (`/participants/{participantId}`)**:
   - Every write (`create`, `update`) must pass `isValidParticipant(incoming())`.
   - `syncKey` must strictly equal `'diaba-server-sync-v1'`.
   - `userId` must be a non-empty string `<= 128` chars matching `^[a-zA-Z0-9_\-@.+]+$`.
   - All string fields (`username`, `firstName`, `email`, `platform`, `plan`, `status`, `installSource`, `installedAt`, `firstSeenIso`, `lastSeenIso`, `activatedAt`, `expiresAt`, `paymentMethod`, `transactionId`, `adminNote`, `deviceInfo`, `updatedAt`) enforce explicit `.size()` bounds.
   - `list` queries are restricted to records with `resource.data.syncKey == 'diaba-server-sync-v1'` or verified administrators (`isAdmin()`).
4. **Server State Snapshot Integrity (`/server_state/{stateId}`)**:
   - Every write (`create`, `update`) must pass `isValidServerState(incoming())`.
   - `stateId` must match the document path variable and `isValidId(stateId)`.
   - `payloadJson` is bounded to `<= 900000` bytes to prevent 1MB document limit overflow.
5. **Admin Protection (`/admins/{adminId}`)**:
   - Only verified bootstrapped administrators (`wowodoley@gmail.com` or `uchinserg@gmail.com` with `email_verified == true`) or existing documents in `/admins/$(request.auth.uid)` are recognized by `isAdmin()`.

## 2. The "Dirty Dozen" Payloads
1. **Missing `syncKey` on `/participants/web-123`**: `{ "userId": "web-123", "platform": "web", "firstSeenIso": "2026-10-31T00:00:00Z", "lastSeenIso": "2026-10-31T00:00:00Z" }` -> `PERMISSION_DENIED`.
2. **Invalid `syncKey` value**: `{ "userId": "web-123", "syncKey": "invalid", "platform": "web", "firstSeenIso": "2026-10-31T00:00:00Z", "lastSeenIso": "2026-10-31T00:00:00Z" }` -> `PERMISSION_DENIED`.
3. **Shadow/Ghost Field injection on `/participants/web-123`**: `{ "userId": "web-123", "syncKey": "diaba-server-sync-v1", "platform": "web", "firstSeenIso": "2026-10-31T00:00:00Z", "lastSeenIso": "2026-10-31T00:00:00Z", "isSuperHacker": true }` -> `PERMISSION_DENIED`.
4. **Oversized `firstName` (> 128 chars)**: `{ "userId": "web-123", "syncKey": "diaba-server-sync-v1", "platform": "web", "firstName": "<200 chars>", "firstSeenIso": "2026-10-31T00:00:00Z", "lastSeenIso": "2026-10-31T00:00:00Z" }` -> `PERMISSION_DENIED`.
5. **Invalid `platform` enum**: `{ "userId": "web-123", "syncKey": "diaba-server-sync-v1", "platform": "ios_hack", "firstSeenIso": "2026-10-31T00:00:00Z", "lastSeenIso": "2026-10-31T00:00:00Z" }` -> `PERMISSION_DENIED`.
6. **Type poisoning on `isInstalled` (string instead of bool)**: `{ "userId": "web-123", "syncKey": "diaba-server-sync-v1", "platform": "web", "isInstalled": "yes", "firstSeenIso": "2026-10-31T00:00:00Z", "lastSeenIso": "2026-10-31T00:00:00Z" }` -> `PERMISSION_DENIED`.
7. **Unverified email admin spoofing on `/admins/uid1`**: `auth: { uid: 'uid1', token: { email: 'wowodoley@gmail.com', email_verified: false } }` -> `PERMISSION_DENIED`.
8. **Non-admin write to `/admins/uid2`**: `auth: { uid: 'uid2', token: { email: 'attacker@gmail.com', email_verified: true } }` -> `PERMISSION_DENIED`.
9. **Oversized `payloadJson` (> 900,000 chars) on `/server_state/diaba_registry_store_v1`** -> `PERMISSION_DENIED`.
10. **Mismatched `stateId` in `/server_state/diaba_registry_store_v1`**: `{ "stateId": "other_id", "syncKey": "diaba-server-sync-v1", "payloadJson": "{}", "updatedAt": "2026-10-31T00:00:00Z" }` -> `PERMISSION_DENIED`.
11. **Immutable `userId` mutation during participant update**: changing `userId` from `"web-123"` to `"web-456"` -> `PERMISSION_DENIED`.
12. **Write to unknown collection `/unprotected_collection/doc1`** -> `PERMISSION_DENIED`.
