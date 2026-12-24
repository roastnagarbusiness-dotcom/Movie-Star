/**
 * Specification test matrix for Movie Star Firestore security rules.
 * Mirrors the "Dirty Dozen" adversarial scenarios from security_spec.md.
 */

export interface DirtyDozenCase {
  id: string;
  title: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    title: 'Self-approved purchase creation',
    collection: 'purchases/p1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().status == "pending" is strictly enforced on create.',
  },
  {
    id: 'DD-02',
    title: 'Amount tampering against catalog price',
    collection: 'purchases/p2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'get(/videos/{videoId}).data.price == incoming().amount is verified server-side.',
  },
  {
    id: 'DD-03',
    title: 'Shadow field injection (isVerified: true)',
    collection: 'purchases/p3',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'hasOnly() rejects undeclared keys inside isValidPurchase.',
  },
  {
    id: 'DD-04',
    title: 'Malformed UTR (short or alphanumeric)',
    collection: 'purchases/p4',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'utrNumber must match ^[0-9]{12}$ with exact length 12.',
  },
  {
    id: 'DD-05',
    title: 'Identity spoofing on purchase',
    collection: 'purchases/p5',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().userId == request.auth.uid and userEmail == token.email.',
  },
  {
    id: 'DD-06',
    title: 'Non-admin video catalog write',
    collection: 'videos/hack1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Only isAdmin() can create, update, or delete videos.',
  },
  {
    id: 'DD-07',
    title: 'Non-admin UPI QR hijack',
    collection: 'settings/payment',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Only isAdmin() can update payment settings.',
  },
  {
    id: 'DD-08',
    title: 'Non-admin passcode hash read',
    collection: 'settings/adminSecurity',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Passcode hash document is strictly admin-only.',
  },
  {
    id: 'DD-09',
    title: 'Cross-user activity log scrape',
    collection: 'activityLogs',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'Activity logs contain PII and are restricted to isAdmin().',
  },
  {
    id: 'DD-10',
    title: 'Cross-user profile PII read',
    collection: 'users/user_b',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Only isOwner(userId) or isAdmin() may read user profiles.',
  },
  {
    id: 'DD-11',
    title: 'Arbitrary stats counter inflation',
    collection: 'stats/public',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Non-admin verified users may only increment totalDownloads by exactly +1.',
  },
  {
    id: 'DD-12',
    title: 'Client timestamp forgery',
    collection: 'purchases/p6',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'createdAt and updatedAt must strictly equal request.time.',
  },
  {
    id: 'DD-13',
    title: 'Unverified admin email spoof',
    collection: 'videos/v1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    reason: 'isAdmin() requires request.auth.token.email_verified == true.',
  },
  {
    id: 'DD-14',
    title: 'Invalid path variable ID poisoning',
    collection: 'videos/' + 'a'.repeat(150),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId() limits ID length to <= 128 and allows only [a-zA-Z0-9_-].',
  },
];
