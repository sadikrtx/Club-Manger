# Security Specification — Banbaria Genius Student Club

## 1. Core Data Invariants
1. **Closed Bootstrap Lock**: `system/bootstrap` can only be created once when it does not exist, atomically alongside the first user's `users/{uid}` record with `role: 'president'` and `status: 'approved'`. Once created, it can never be deleted or recreated.
2. **Last President Guarantee**: `system/bootstrap.presidentCount` is strictly `>= 1`. Any promotion to or demotion from an approved `president` role atomically updates `presidentCount` via `getAfter()` verification. A president can never demote or reject themselves.
3. **Zero Unapproved Club Access**: `club/profile` and `clubAssets/logo` are readable ONLY by users whose `users/{request.auth.uid}` document exists with `status == 'approved'` and a valid non-empty role. Unapproved (`pending`), `rejected`, and signed-out users receive `PERMISSION_DENIED`.
4. **Strict PII Isolation**: `users/{uid}` and `userAvatars/{uid}` contain personal data (email, phone, address, blood group, photo) and are readable only by the document owner or an approved `president`. No blanket `isSignedIn()` reads or lists exist.
5. **Pre-Approved Auto-Role Integrity**: Auto-claiming a role from `preApproved/{emailId}` requires `request.auth.token.email_verified == true`, exact lowercased email match, exact role match, and atomic deletion of the invite via `!existsAfter(...)`.
6. **Strict Validation Blueprints & Immutable Fields**: Every write runs through an `isValid*` helper checking exact keys, types, size bounds, regex patterns, and `request.time` server timestamps. `uid`, `createdAt`, and `initializedAt` are immutable.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Self-Admin on Sign-up**: After bootstrap, new user writes `users/{uid}` with `status: 'approved'`, `role: 'president'`.
2. **Re-Bootstrap Attack**: Attacker tries to overwrite or recreate `system/bootstrap` after initialization.
3. **Unapproved Club Read**: Signed-in `pending` user calls `getDoc(doc(db, 'club', 'profile'))`.
4. **Rejected Logo Read**: Signed-in `rejected` user calls `getDoc(doc(db, 'clubAssets', 'logo'))`.
5. **Self Role Escalation**: Approved `member` updates own `users/{uid}` changing `role` to `'president'`.
6. **Self Demotion of President**: Approved `president` updates own `users/{uid}` changing `role` to `'member'` or `status` to `'rejected'`.
7. **Demote Last President**: Sole `president` tries to demote another or decrement `presidentCount` to `0`.
8. **Shadow Field Injection**: Approved user updates own `users/{uid}` adding `{ isVerified: true }`.
9. **Spoofed Unverified Pre-Approval Claim**: User with `email_verified: false` attempts to read/claim `preApproved/target@example.com`.
10. **PII Snooping**: Approved `member` tries `getDoc(doc(db, 'users', 'otherUid'))` or `getDocs(collection(db, 'users'))`.
11. **Oversized Payload / Poisoned ID**: Attacker writes a 1MB `about` string on `club/profile` or invalid characters in a document ID.
12. **Client-Forged Timestamp**: Client attempts to set `createdAt` or `updatedAt` to a custom past/future timestamp instead of `serverTimestamp()`.
