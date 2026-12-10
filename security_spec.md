# Firestore Security Specification — Bot Arena Player Profiles

## Phase 0: Data Invariants
1. **Owner Isolation (PII Boundary)**: Only the authenticated verified owner (`request.auth.uid == userId`) can read, create, update, or delete `/profiles/{userId}` containing email and private account progression. `allow list` on `/profiles` is strictly `false`.
2. **Immutable Player ID (`gameId`)**: Once a profile is created with a 9-digit `gameId` matching `^[0-9]{9}$`, `gameId` and `uid` and `createdAt` can NEVER be altered.
3. **One-Time Name Customization Lock**: `nameCustomized` starts `false` or `true`. Once `existing().nameCustomized == true`, `incoming().playerName == existing().playerName` and `incoming().nameCustomized == true` MUST hold on every subsequent update across both `/profiles/{userId}` and `/publicProfiles/{gameId}`. It can NEVER revert to `false`.
4. **Atomic Profile + Public Card Sync**: Creating `/publicProfiles/{gameId}` requires `/profiles/{request.auth.uid}` to exist in the same write batch (`existsAfter`), and `ownerUid == request.auth.uid`.
5. **No Shadow Fields or Unbounded Arrays**: Every document validates exact required/allowed keys via `hasAll` + `hasOnly` and strict string length & regex bounds (`maxLength`, `pattern`).
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` (serverTimestamp).

## The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/profiles/uid123` -> `PERMISSION_DENIED`.
2. **Cross-User Private Read**: User B (`uidB`) trying `get` on `/profiles/uidA` -> `PERMISSION_DENIED`.
3. **Unverified Email Spoof**: Signed-in user with `email_verified == false` attempting `create` on `/profiles/uidA` -> `PERMISSION_DENIED`.
4. **UID Spoofing on Create**: User A writing `uid: "uidB"` inside `/profiles/uidA` -> `PERMISSION_DENIED`.
5. **Second Name Change Bypass**: Profile already has `nameCustomized: true, playerName: "Alpha"` and user sends update `{ playerName: "Beta", nameCustomized: true }` -> `PERMISSION_DENIED`.
6. **Resetting `nameCustomized` Flag**: Profile has `nameCustomized: true`, user sends `{ nameCustomized: false }` -> `PERMISSION_DENIED`.
7. **Mutating Immutable `gameId`**: User attempts to change `gameId` from `"123456789"` to `"999999999"` -> `PERMISSION_DENIED`.
8. **Shadow / Privilege Escalation Field**: User appends `isAdmin: true` or `role: "admin"` to `/profiles/uidA` -> `PERMISSION_DENIED` (`hasOnly` rejects).
9. **Resource Poisoning (1MB String)**: User writes 2,000-character `bio` or `playerName` -> `PERMISSION_DENIED` (`size()` cap).
10. **ID Poisoning**: Document ID `../../etc/passwd` or 500-char string -> `PERMISSION_DENIED` (`isValidId` / `isValidGameId`).
11. **Client Timestamp Tampering**: Client passes fake `updatedAt: new Date(2099, 0, 1)` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`request.time`).
12. **Blanket List Scraping**: User runs `getDocs(collection(db, 'publicProfiles'))` without `where('ownerUid', '==', uid)` -> `PERMISSION_DENIED` (`allow list` requires `resource.data.ownerUid == request.auth.uid`).
