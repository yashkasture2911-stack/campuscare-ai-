# CampusCare AI — Security Specification

## 1. Data Invariants

1. **Zero PII in Public Collections**: Public `reports` and `tracking_receipts` never store reporter names, PRNs, emails, or phone numbers.
2. **Confidential Isolation**: Sensitive concerns (`isSensitive == true`, `visibility == 'restricted_admin'`) are stored exclusively in `/sensitive_reports/{reportId}` and can only be read, listed, or updated by verified authorized administrators (`isSensitiveReviewer()`).
3. **Anti-Scraping on Tracking**: `/tracking_receipts` explicitly forbids `list` queries (`allow list: if false;`) and only permits single-document `get` by exact `trackingId`.
4. **Immutable Initial State on Submission**: Client submissions to `reports`, `sensitive_reports`, and `tracking_receipts` must start at `status == 'Submitted'`, enforce `createdAt == request.time`, and match strict key/size/type schemas.
5. **PIN-Gated Follow-Ups**: Reporter follow-ups under `/tracking_receipts/{trackingId}/followups` must prove knowledge of the private `followUpPinHash` stored on the parent receipt, and follow-ups for sensitive reports are readable only by authorized sensitive reviewers.
6. **Verified Admin Privileges**: Admin access requires Google Auth with `email_verified == true` and either the bootstrapped super-admin email or an explicit allowlisted document in `/admins/{uid}` or `/authorized_emails/{email}`.

## 2. The "Dirty Dozen" Payloads

1. **Shadow Field Injection on Report**: Submitting `{ ...validReport, isAdminApproved: true }` to `/reports/{id}` -> DENIED by `hasOnly(...)`.
2. **Sensitive Flag Bypass in Public Reports**: Submitting `{ ...validReport, isSensitive: true }` to `/reports/{id}` -> DENIED (`isSensitive == false` enforced).
3. **Unauthenticated List on Sensitive Reports**: Calling `getDocs(collection(db, 'sensitive_reports'))` without admin role -> DENIED (`allow list: if isSensitiveReviewer()`).
4. **Unauthenticated List on Tracking Receipts**: Calling `getDocs(collection(db, 'tracking_receipts'))` to scrape tracking IDs -> DENIED (`allow list: if false`).
5. **Email Spoofing Attack**: Authenticating with `email == 'yashkasture2911@gmail.com'` while `email_verified == false` -> DENIED (`email_verified == true` enforced).
6. **Self-Privilege Escalation**: Writing `{ role: 'super_admin', canViewSensitive: true }` to `/admins/$(uid)` as a regular user -> DENIED (`allow write: if isSuperAdmin()`).
7. **Status Shortcutting on Create**: Submitting a report with `status: 'Resolved'` directly -> DENIED (`status == 'Submitted'` enforced on create).
8. **Resource Exhaustion / ID Poisoning**: Creating `/reports/a...<1500 chars>` -> DENIED by `isValidId(reportId)` (`size() <= 128` and regex).
9. **Value Poisoning on Update**: Admin or non-admin updating `title` to a 500KB string -> DENIED by `isValidReport(incoming())` running on every update.
10. **Forged Timestamp**: Submitting `createdAt: new Date('2020-01-01')` -> DENIED (`createdAt == request.time` enforced).
11. **Follow-Up PIN Spoofing**: Creating a follow-up with wrong `pinHash` under `/tracking_receipts/{trackingId}/followups/{msgId}` -> DENIED (`incoming().pinHash == get(...).data.followUpPinHash`).
12. **Terminal State Tampering**: Attempting to upvote or modify a `'Closed'` report as a non-admin -> DENIED (`existing().status != 'Closed'`).
