# Movie Star Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Catalog Authority**: Only verified admins (`roastnagar.business@gmail.com` or UID in `/admins`) can create, update, or delete `/videos/{videoId}`, `/settings/payment`, and `/settings/adminSecurity`.
2. **Purchase Integrity**:
   - A purchase can only be created by a verified signed-in user with `userId == request.auth.uid`, `status == 'pending'`, `reviewedBy == ''`, an exact 12-digit `utrNumber`, `createdAt == request.time`, and an existing `/videos/{videoId}` whose `price` matches `incoming().amount`.
   - Buyers can NEVER self-approve (`status: 'approved'`) or mutate `amount`, `videoId`, or `userId`.
   - Only admins can transition `status` between `'pending'`, `'approved'`, and `'rejected'`.
3. **PII Isolation**:
   - `/users/{userId}` is readable/writable only by `isOwner(userId)` or `isAdmin()`.
   - `/activityLogs/{logId}` is readable/listable exclusively by `isAdmin()`. Users may only create logs attributed to their own `request.auth.uid`.
   - `/purchases/{purchaseId}` list queries are enforced rule-side (`isAdmin() || resource.data.userId == request.auth.uid`).
   - `/presence/{sessionId}` stores zero PII (only `uid`, `watchingTitle`, `lastSeen`).
4. **Admin Passcode Isolation**: `/settings/adminSecurity` is strictly `isAdmin()` read and write.
5. **Counter Integrity**: Non-admin verified users may only increment `stats/public.totalDownloads` by exactly `+1` on `update`. Only admins may update `totalPurchases`, `totalRevenue`, or `totalBuyers`.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Approved Purchase**: User creates `/purchases/p1` with `status: "approved"` -> MUST DENY.
2. **Price Tampering**: User creates `/purchases/p2` with `amount: 1` for a video priced at `120` -> MUST DENY.
3. **Shadow Field Injection**: User creates `/purchases/p3` with extra ghost field `isVerified: true` -> MUST DENY.
4. **Malformed UTR**: User creates `/purchases/p4` with `utrNumber: "12345"` or `"1234567890ab"` -> MUST DENY.
5. **Identity Spoofing on Purchase**: User A creates `/purchases/p5` with `userId: "user_b"` -> MUST DENY.
6. **Non-Admin Video Creation**: Regular user creates `/videos/hack1` -> MUST DENY.
7. **Non-Admin Payment QR Hijack**: Regular user writes `/settings/payment` with attacker `upiId` -> MUST DENY.
8. **Admin Passcode Leak**: Regular user reads `/settings/adminSecurity` -> MUST DENY.
9. **Cross-User Activity Log Scrape**: Regular user lists `/activityLogs` -> MUST DENY.
10. **PII Profile Read**: User A reads `/users/user_b` -> MUST DENY.
11. **Arbitrary Download Counter Inflation**: Regular user updates `/stats/public.totalDownloads` by `+5000` -> MUST DENY.
12. **Client Timestamp Forgery**: User creates `/purchases/p6` with a past client timestamp instead of `request.time` -> MUST DENY.
13. **Unverified Admin Email Spoof**: Caller sets email to `roastnagar.business@gmail.com` with `email_verified: false` -> MUST DENY.
14. **ID Poisoning**: Caller targets `/videos/` with a 150-char invalid ID containing spaces -> MUST DENY.
