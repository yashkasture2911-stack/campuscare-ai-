/**
 * Security Rule Verification Suite for CampusCare AI
 * Verifies the 12 Dirty Dozen adversarial payloads documented in security_spec.md
 * against the Firestore Emulator or rule specification invariants.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  payloadSummary: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Report',
    collection: 'reports',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Includes undeclared field isAdminApproved: true; rejected by keys().hasOnly().',
  },
  {
    id: 2,
    name: 'Sensitive Flag Bypass in Public Reports',
    collection: 'reports',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Sets isSensitive: true in /reports; rejected by data.isSensitive == false.',
  },
  {
    id: 3,
    name: 'Unauthenticated List on Sensitive Reports',
    collection: 'sensitive_reports',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Non-reviewer queries /sensitive_reports; rejected by isSensitiveReviewer().',
  },
  {
    id: 4,
    name: 'Unauthenticated List on Tracking Receipts',
    collection: 'tracking_receipts',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Attempts collection scan on /tracking_receipts; rejected by allow list: if false.',
  },
  {
    id: 5,
    name: 'Email Spoofing Attack',
    collection: 'sensitive_reports',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Admin email claim with email_verified: false; rejected by isVerifiedUser().',
  },
  {
    id: 6,
    name: 'Self-Privilege Escalation',
    collection: 'admins',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Standard user writes /admins/{uid} with role: super_admin; rejected by isSuperAdmin().',
  },
  {
    id: 7,
    name: 'Status Shortcutting on Create',
    collection: 'reports',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Creates report with status: Resolved; rejected by incoming().status == Submitted.',
  },
  {
    id: 8,
    name: 'ID Poisoning / Resource Exhaustion',
    collection: 'reports',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Uses 1500-char document ID; rejected by isValidId().',
  },
  {
    id: 9,
    name: 'Value Poisoning on Update',
    collection: 'reports',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Updates title to >140 chars or invalid type; rejected by isValidReport(incoming()).',
  },
  {
    id: 10,
    name: 'Forged Creation Timestamp',
    collection: 'reports',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Supplies backdated createdAt instead of serverTimestamp(); rejected by request.time check.',
  },
  {
    id: 11,
    name: 'Follow-Up PIN Spoofing',
    collection: 'tracking_receipts/CC-2026-8F2K/followups',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Supplies mismatched pinHash on reporter follow-up; rejected against parent followUpPinHash.',
  },
  {
    id: 12,
    name: 'Terminal State Tampering',
    collection: 'reports',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    payloadSummary: 'Non-admin attempts upvote on Closed report; rejected by existing().status != Closed.',
  },
];
