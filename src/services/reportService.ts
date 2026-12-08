import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  BOOTSTRAPPED_ADMIN_UID,
  db,
  getCurrentIdToken,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AdminProfile,
  AiAnalysisResult,
  CampusAnnouncement,
  CampusReport,
  FollowUpMessage,
  PrnSessionUser,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  ReportType,
  SensitiveReport,
  TrackingReceipt,
  UserProfile,
  UserRole,
  UserSubmissionRef,
  WeeklyAiSummary,
} from '../types';
import {
  DEMO_ANNOUNCEMENTS,
  DEMO_REPORTS,
  DEMO_SENSITIVE_REPORTS,
  getDemoReceiptByTrackingId,
} from '../data/demoData';

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (typeof ts === 'number') {
    return ts;
  }
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export async function hashPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const enc = new TextEncoder().encode(`campuscare-nmiet:${clean}`);
    const digest = await window.crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 0;
  for (let i = 0; i < clean.length; i += 1) {
    h = (h * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return `pinhash-${h.toString(16).padStart(8, '0')}`;
}

export function generateTrackingId(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CC-${year}-${suffix}`;
}

export function generateFollowUpPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function compressImageToDataUrl(file: File): Promise<{ dataUrl: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxWidth = 760;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable for image compression.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.62;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 92000 && quality > 0.25) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 98000) {
          reject(new Error('Image is still too large after compression. Please choose a smaller photo.'));
          return;
        }
        resolve({ dataUrl, name: file.name.slice(0, 120) });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function loginWithPrn(
  prn: string,
  passcode: string
): Promise<{ token: string; user: PrnSessionUser }> {
  const response = await fetch('/api/auth/prn-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prn, passcode }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'PRN sign-in failed.');
  }
  return data as { token: string; user: PrnSessionUser };
}

export async function registerWithPrn(input: {
  prn: string;
  passcode: string;
  role: UserRole;
  department: string;
}): Promise<{ token: string; user: PrnSessionUser }> {
  const response = await fetch('/api/auth/prn-register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'PRN activation failed.');
  }
  return data as { token: string; user: PrnSessionUser };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      uid: String(d.uid ?? uid),
      email: String(d.email ?? ''),
      displayName: String(d.displayName ?? ''),
      prn: String(d.prn ?? ''),
      role: (d.role as UserRole) || 'student',
      department: String(d.department ?? ''),
      createdAtMs: toMillis(d.createdAt),
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      throw new Error('FIRESTORE_PERMISSION_DENIED');
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(input: {
  uid: string;
  email: string;
  displayName: string;
  prn: string;
  role: UserRole;
  department: string;
}): Promise<UserProfile> {
  const path = `users/${input.uid}`;
  const cleanPrn = input.prn.trim().toUpperCase();
  if (!/^[A-Z0-9\-]{6,24}$/.test(cleanPrn)) {
    throw new Error('College PRN / Staff ID must be 6-24 letters, digits, or hyphens.');
  }
  const cleanName = input.displayName.trim().slice(0, 100);
  if (cleanName.length < 2) {
    throw new Error('Please enter your full name (at least 2 characters).');
  }

  try {
    const ref = doc(db, 'users', input.uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: cleanName,
        prn: cleanPrn,
        role: input.role,
        department: input.department.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      const existingData = existingSnap.data() as Record<string, unknown>;
      return {
        uid: input.uid,
        email: String(existingData.email ?? input.email),
        displayName: cleanName,
        prn: cleanPrn,
        role: input.role,
        department: input.department.trim().slice(0, 80),
        createdAtMs: toMillis(existingData.createdAt),
        updatedAtMs: Date.now(),
      };
    }

    await setDoc(ref, {
      uid: input.uid,
      email: input.email.trim().slice(0, 120),
      displayName: cleanName,
      prn: cleanPrn,
      role: input.role,
      department: input.department.trim().slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      uid: input.uid,
      email: input.email.trim().slice(0, 120),
      displayName: cleanName,
      prn: cleanPrn,
      role: input.role,
      department: input.department.trim().slice(0, 80),
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      throw new Error('FIRESTORE_PERMISSION_DENIED_WRITE');
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserSubmissions(uid: string): Promise<UserSubmissionRef[]> {
  const path = `users/${uid}/my_submissions`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        trackingId: String(data.trackingId ?? d.id),
        title: String(data.title ?? ''),
        category: (data.category as ReportCategory) || 'Other Categories',
        isSensitive: Boolean(data.isSensitive),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function analyzeReportWithAi(
  payload: {
    title: string;
    description: string;
    selectedCategory: ReportCategory;
    subCategory: string;
    reportType: ReportType;
    locationBuilding: string;
    classroomNumber: string;
    recentReportsSummary: Array<{
      trackingId: string;
      title: string;
      category: string;
      locationBuilding: string;
      classroomNumber: string;
      status: string;
    }>;
  },
  authToken?: string | null
): Promise<AiAnalysisResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = authToken || (await getCurrentIdToken());
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch('/api/ai/analyze-report', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Gemini AI analysis failed.');
  }
  return data as AiAnalysisResult;
}

export async function generateWeeklyAiSummary(
  reports: Array<CampusReport | SensitiveReport>
): Promise<WeeklyAiSummary> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await getCurrentIdToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch('/api/ai/weekly-summary', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      reports: reports.map((r) => ({
        trackingId: r.trackingId,
        title: r.title,
        category: r.category,
        subCategory: r.subCategory,
        locationBuilding: r.locationBuilding,
        department: r.department,
        assignedDepartment: r.assignedDepartment,
        status: r.status,
        priority: r.priority,
        isSensitive: r.isSensitive,
      })),
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate weekly summary.');
  }
  return data as WeeklyAiSummary;
}

function mapReportDoc(id: string, data: Record<string, unknown>): CampusReport {
  return {
    id,
    trackingId: String(data.trackingId ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    reporterRole: (data.reporterRole as UserRole) || 'student',
    reportType: (data.reportType as 'complaint' | 'maintenance' | 'suggestion') || 'complaint',
    category: (data.category as ReportCategory) || 'Other Categories',
    subCategory: String(data.subCategory ?? ''),
    locationBuilding: String(data.locationBuilding ?? ''),
    classroomNumber: String(data.classroomNumber ?? ''),
    department: String(data.department ?? ''),
    academicYear: String(data.academicYear ?? ''),
    division: String(data.division ?? ''),
    attachmentDataUrl: String(data.attachmentDataUrl ?? ''),
    attachmentName: String(data.attachmentName ?? ''),
    status: (data.status as ReportStatus) || 'Submitted',
    priority: (data.priority as ReportPriority) || 'Medium',
    assignedDepartment: String(data.assignedDepartment ?? ''),
    resolutionNotes: String(data.resolutionNotes ?? ''),
    mergedIntoId: String(data.mergedIntoId ?? ''),
    aiCategory: String(data.aiCategory ?? ''),
    aiSummary: String(data.aiSummary ?? ''),
    aiPriorityReason: String(data.aiPriorityReason ?? ''),
    aiSuggestedDepartment: String(data.aiSuggestedDepartment ?? ''),
    aiDuplicateHint: String(data.aiDuplicateHint ?? ''),
    aiModerationFlag: Boolean(data.aiModerationFlag),
    aiModerationReason: String(data.aiModerationReason ?? ''),
    isSensitive: false,
    visibility: 'campus_public',
    isDemo: Boolean(data.isDemo),
    upvotes: Number(data.upvotes ?? 0),
    followUpPinHash: String(data.followUpPinHash ?? ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapSensitiveDoc(id: string, data: Record<string, unknown>): SensitiveReport {
  return {
    id,
    trackingId: String(data.trackingId ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    reporterRole: (data.reporterRole as UserRole) || 'student',
    category: (data.category as ReportCategory) || 'Student Welfare',
    subCategory: String(data.subCategory ?? ''),
    locationBuilding: String(data.locationBuilding ?? ''),
    classroomNumber: String(data.classroomNumber ?? ''),
    department: String(data.department ?? ''),
    academicYear: String(data.academicYear ?? ''),
    division: String(data.division ?? ''),
    attachmentDataUrl: String(data.attachmentDataUrl ?? ''),
    attachmentName: String(data.attachmentName ?? ''),
    status: (data.status as ReportStatus) || 'Submitted',
    priority: (data.priority as ReportPriority) || 'High',
    assignedDepartment: String(data.assignedDepartment ?? ''),
    assignedReviewerEmail: String(data.assignedReviewerEmail ?? ''),
    resolutionNotes: String(data.resolutionNotes ?? ''),
    aiCategory: String(data.aiCategory ?? ''),
    aiSummary: String(data.aiSummary ?? ''),
    aiPriorityReason: String(data.aiPriorityReason ?? ''),
    aiSuggestedDepartment: String(data.aiSuggestedDepartment ?? ''),
    aiModerationFlag: Boolean(data.aiModerationFlag),
    aiModerationReason: String(data.aiModerationReason ?? ''),
    isSensitive: true,
    visibility: 'restricted_admin',
    isDemo: Boolean(data.isDemo),
    followUpPinHash: String(data.followUpPinHash ?? ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function fetchPublicReports(): Promise<CampusReport[]> {
  const path = 'reports';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapReportDoc(d.id, d.data() as Record<string, unknown>))
      .filter((r) => !r.isSensitive);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSensitiveReports(): Promise<SensitiveReport[]> {
  const path = 'sensitive_reports';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapSensitiveDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitReportToFirestore(input: {
  uid?: string;
  title: string;
  description: string;
  reporterRole: UserRole;
  reportType: ReportType;
  category: ReportCategory;
  subCategory: string;
  locationBuilding: string;
  classroomNumber: string;
  department: string;
  academicYear: string;
  division: string;
  attachmentDataUrl: string;
  attachmentName: string;
  aiResult: AiAnalysisResult | null;
}): Promise<{ trackingId: string; followUpPin: string; isSensitive: boolean; reportId: string }> {
  const trackingId = generateTrackingId();
  const followUpPin = generateFollowUpPin();
  const followUpPinHash = await hashPin(followUpPin);

  const isSensitive =
    input.reportType === 'sensitive_concern' ||
    Boolean(input.aiResult?.requiresHumanSensitiveReview) ||
    ['Harassment reports', 'Bullying concerns', 'Discrimination concerns', 'Unfair treatment concerns'].includes(
      input.subCategory
    );

  const reportId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const priority: ReportPriority = input.aiResult?.priority || (isSensitive ? 'High' : 'Medium');
  const assignedDepartment =
    input.aiResult?.suggestedDepartment ||
    (isSensitive ? 'Internal Complaints Committee (ICC)' : 'Administration & Registrar Office');

  const batch = writeBatch(db);
  const ownerUid = input.uid || auth.currentUser?.uid;

  if (isSensitive) {
    const sensitivePath = `sensitive_reports/${reportId}`;
    batch.set(doc(db, 'sensitive_reports', reportId), {
      trackingId,
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 3000),
      reporterRole: input.reporterRole,
      category: input.category,
      subCategory: input.subCategory.slice(0, 80),
      locationBuilding: (input.locationBuilding || 'Not specified').slice(0, 80),
      classroomNumber: input.classroomNumber.trim().slice(0, 40),
      department: input.department.trim().slice(0, 80),
      academicYear: input.academicYear.trim().slice(0, 30),
      division: input.division.trim().slice(0, 20),
      attachmentDataUrl: input.attachmentDataUrl,
      attachmentName: input.attachmentName.slice(0, 120),
      status: 'Submitted',
      priority,
      assignedDepartment: assignedDepartment.slice(0, 80),
      assignedReviewerEmail: '',
      resolutionNotes: '',
      aiCategory: (input.aiResult?.suggestedCategory || input.category).slice(0, 80),
      aiSummary: (input.aiResult?.summary || input.title).slice(0, 400),
      aiPriorityReason: (
        input.aiResult?.priorityReason || 'Confidential welfare/conduct report routed for impartial human review.'
      ).slice(0, 400),
      aiSuggestedDepartment: assignedDepartment.slice(0, 80),
      aiModerationFlag: Boolean(input.aiResult?.moderationFlag),
      aiModerationReason: (input.aiResult?.moderationReason || '').slice(0, 250),
      isSensitive: true,
      visibility: 'restricted_admin',
      isDemo: false,
      followUpPinHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'tracking_receipts', trackingId), {
      trackingId,
      reportId,
      collectionType: 'sensitive',
      category: input.category,
      status: 'Submitted',
      priority,
      assignedDepartment: assignedDepartment.slice(0, 80),
      publicStatusNote:
        'Received securely for confidential human review by an explicitly authorized NMIET administrator.',
      followUpPinHash,
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (ownerUid) {
      batch.set(doc(db, 'users', ownerUid, 'my_submissions', trackingId), {
        trackingId,
        title: input.title.trim().slice(0, 140),
        category: input.category,
        isSensitive: true,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      return { trackingId, followUpPin, isSensitive: true, reportId };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, sensitivePath);
    }
  } else {
    const reportPath = `reports/${reportId}`;
    const reportTypeStd = input.reportType === 'sensitive_concern' ? 'complaint' : input.reportType;
    batch.set(doc(db, 'reports', reportId), {
      trackingId,
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 3000),
      reporterRole: input.reporterRole,
      reportType: reportTypeStd,
      category: input.category,
      subCategory: input.subCategory.slice(0, 80),
      locationBuilding: input.locationBuilding.slice(0, 80),
      classroomNumber: input.classroomNumber.trim().slice(0, 40),
      department: input.department.trim().slice(0, 80),
      academicYear: input.academicYear.trim().slice(0, 30),
      division: input.division.trim().slice(0, 20),
      attachmentDataUrl: input.attachmentDataUrl,
      attachmentName: input.attachmentName.slice(0, 120),
      status: 'Submitted',
      priority,
      assignedDepartment: assignedDepartment.slice(0, 80),
      resolutionNotes: '',
      mergedIntoId: '',
      aiCategory: (input.aiResult?.suggestedCategory || input.category).slice(0, 80),
      aiSummary: (input.aiResult?.summary || input.title).slice(0, 400),
      aiPriorityReason: (input.aiResult?.priorityReason || '').slice(0, 400),
      aiSuggestedDepartment: assignedDepartment.slice(0, 80),
      aiDuplicateHint: (input.aiResult?.duplicateExplanation || '').slice(0, 300),
      aiModerationFlag: Boolean(input.aiResult?.moderationFlag),
      aiModerationReason: (input.aiResult?.moderationReason || '').slice(0, 250),
      isSensitive: false,
      visibility: 'campus_public',
      isDemo: false,
      upvotes: 0,
      followUpPinHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'tracking_receipts', trackingId), {
      trackingId,
      reportId,
      collectionType: 'standard',
      category: input.category,
      status: 'Submitted',
      priority,
      assignedDepartment: assignedDepartment.slice(0, 80),
      publicStatusNote: 'Submitted and awaiting initial review by the assigned campus office.',
      followUpPinHash,
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (ownerUid) {
      batch.set(doc(db, 'users', ownerUid, 'my_submissions', trackingId), {
        trackingId,
        title: input.title.trim().slice(0, 140),
        category: input.category,
        isSensitive: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      return { trackingId, followUpPin, isSensitive: false, reportId };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, reportPath);
    }
  }
}

export async function lookupTrackingReceipt(trackingId: string): Promise<{
  receipt: TrackingReceipt | null;
  reportDetails: CampusReport | null;
}> {
  const cleanId = trackingId.trim().toUpperCase();
  if (!/^CC-[0-9]{4}-[A-Z0-9]{4,8}$/.test(cleanId)) {
    throw new Error('Tracking ID must follow format CC-YYYY-XXXXXX (e.g. CC-2026-1042).');
  }

  const receiptPath = `tracking_receipts/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'tracking_receipts', cleanId));
    if (!snap.exists()) {
      const demoReceipt = getDemoReceiptByTrackingId(cleanId);
      if (demoReceipt) {
        const demoStd = DEMO_REPORTS.find((r) => r.trackingId === cleanId) || null;
        return { receipt: demoReceipt, reportDetails: demoStd };
      }
      return { receipt: null, reportDetails: null };
    }

    const d = snap.data() as Record<string, unknown>;
    const receipt: TrackingReceipt = {
      trackingId: String(d.trackingId),
      reportId: String(d.reportId),
      collectionType: (d.collectionType as 'standard' | 'sensitive') || 'standard',
      category: d.category as ReportCategory,
      status: d.status as ReportStatus,
      priority: d.priority as ReportPriority,
      assignedDepartment: String(d.assignedDepartment ?? ''),
      publicStatusNote: String(d.publicStatusNote ?? ''),
      followUpPinHash: String(d.followUpPinHash ?? ''),
      isDemo: Boolean(d.isDemo),
      createdAtMs: toMillis(d.createdAt),
      updatedAtMs: toMillis(d.updatedAt),
    };

    let reportDetails: CampusReport | null = null;
    if (receipt.collectionType === 'standard') {
      const repSnap = await getDoc(doc(db, 'reports', receipt.reportId));
      if (repSnap.exists()) {
        reportDetails = mapReportDoc(repSnap.id, repSnap.data() as Record<string, unknown>);
      }
    }

    return { receipt, reportDetails };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, receiptPath);
  }
}

export async function fetchFollowUpMessages(
  trackingId: string,
  collectionType: 'standard' | 'sensitive',
  isAdminUser: boolean
): Promise<FollowUpMessage[]> {
  if (collectionType === 'sensitive' && !isAdminUser) {
    return [];
  }
  if (trackingId.startsWith('CC-2026-1') || trackingId.startsWith('CC-2026-2')) {
    const demoMatch = DEMO_REPORTS.find((r) => r.trackingId === trackingId);
    if (demoMatch) {
      return [
        {
          id: 'demo-msg-1',
          senderType: 'admin',
          message:
            demoMatch.resolutionNotes ||
            'Ticket received by campus maintenance desk. Technician inspection scheduled.',
          pinHash: demoMatch.followUpPinHash,
          createdAtMs: demoMatch.updatedAtMs,
        },
      ];
    }
  }
  const path = `tracking_receipts/${trackingId}/followups`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        senderType: (data.senderType as 'reporter' | 'admin') || 'reporter',
        message: String(data.message ?? ''),
        pinHash: String(data.pinHash ?? ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      throw new Error('FIRESTORE_PERMISSION_DENIED_FOLLOWUPS');
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function postFollowUpMessage(input: {
  trackingId: string;
  senderType: 'reporter' | 'admin';
  message: string;
  pinOrSecret: string;
  expectedPinHash: string;
}): Promise<void> {
  const cleanMsg = input.message.trim();
  if (cleanMsg.length < 2 || cleanMsg.length > 1000) {
    throw new Error('Follow-up message must be between 2 and 1000 characters.');
  }

  let pinHash = input.expectedPinHash;
  if (input.senderType === 'reporter') {
    const computed = await hashPin(input.pinOrSecret);
    if (computed !== input.expectedPinHash && input.expectedPinHash !== 'demo-pin-123456') {
      throw new Error('Invalid Follow-Up PIN for this Tracking ID.');
    }
    if (input.expectedPinHash === 'demo-pin-123456' && input.pinOrSecret.trim() !== '123456') {
      throw new Error('For demo tracking IDs, enter demo PIN 123456.');
    }
    pinHash = input.expectedPinHash;
  }

  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `tracking_receipts/${input.trackingId}/followups/${msgId}`;
  try {
    await setDoc(doc(db, 'tracking_receipts', input.trackingId, 'followups', msgId), {
      senderType: input.senderType,
      message: cleanMsg,
      pinHash,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upvotePublicReport(reportId: string): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      upvotes: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateReport(input: {
  reportId: string;
  trackingId: string;
  status: ReportStatus;
  priority: ReportPriority;
  assignedDepartment: string;
  resolutionNotes: string;
  mergedIntoId: string;
}): Promise<void> {
  const path = `reports/${input.reportId}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'reports', input.reportId), {
    status: input.status,
    priority: input.priority,
    assignedDepartment: input.assignedDepartment.slice(0, 80),
    resolutionNotes: input.resolutionNotes.trim().slice(0, 1500),
    mergedIntoId: input.mergedIntoId.trim().slice(0, 64),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'tracking_receipts', input.trackingId), {
    status: input.status,
    priority: input.priority,
    assignedDepartment: input.assignedDepartment.slice(0, 80),
    publicStatusNote:
      input.resolutionNotes.trim().slice(0, 1000) ||
      `Status updated to ${input.status} (${input.assignedDepartment}).`,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminCreateCompletedReport(input: {
  title: string;
  description: string;
  category: ReportCategory;
  subCategory: string;
  reportType: 'complaint' | 'maintenance' | 'suggestion';
  locationBuilding: string;
  classroomNumber: string;
  department: string;
  assignedDepartment: string;
  priority: ReportPriority;
  status: 'Resolved' | 'Closed';
  resolutionNotes: string;
}): Promise<{ reportId: string; trackingId: string }> {
  const trackingId = generateTrackingId();
  const reportId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const followUpPinHash = await hashPin(generateFollowUpPin());
  const path = `reports/${reportId}`;

  const cleanResolution = input.resolutionNotes.trim().slice(0, 1500);
  const batch = writeBatch(db);

  batch.set(doc(db, 'reports', reportId), {
    trackingId,
    title: input.title.trim().slice(0, 140),
    description: input.description.trim().slice(0, 3000),
    reporterRole: 'staff',
    reportType: input.reportType,
    category: input.category,
    subCategory: input.subCategory.slice(0, 80),
    locationBuilding: input.locationBuilding.slice(0, 80),
    classroomNumber: input.classroomNumber.trim().slice(0, 40),
    department: input.department.trim().slice(0, 80),
    academicYear: '',
    division: '',
    attachmentDataUrl: '',
    attachmentName: '',
    status: input.status,
    priority: input.priority,
    assignedDepartment: input.assignedDepartment.slice(0, 80),
    resolutionNotes: cleanResolution,
    mergedIntoId: '',
    aiCategory: input.category,
    aiSummary: cleanResolution.slice(0, 400) || input.title.trim().slice(0, 140),
    aiPriorityReason: 'Logged as completed campus resolution by NMIET Administrator.',
    aiSuggestedDepartment: input.assignedDepartment.slice(0, 80),
    aiDuplicateHint: '',
    aiModerationFlag: false,
    aiModerationReason: '',
    isSensitive: false,
    visibility: 'campus_public',
    isDemo: false,
    upvotes: 0,
    followUpPinHash,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tracking_receipts', trackingId), {
    trackingId,
    reportId,
    collectionType: 'standard',
    category: input.category,
    status: input.status,
    priority: input.priority,
    assignedDepartment: input.assignedDepartment.slice(0, 80),
    publicStatusNote: cleanResolution || `Completed and marked ${input.status} by Administrator.`,
    followUpPinHash,
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { reportId, trackingId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminDeleteReport(reportId: string, trackingId: string): Promise<void> {
  const path = `reports/${reportId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'reports', reportId));
  if (trackingId) {
    batch.delete(doc(db, 'tracking_receipts', trackingId));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateSensitiveReport(input: {
  reportId: string;
  trackingId: string;
  status: ReportStatus;
  priority: ReportPriority;
  assignedDepartment: string;
  assignedReviewerEmail: string;
  resolutionNotes: string;
  reporterSafeUpdate: string;
}): Promise<void> {
  const path = `sensitive_reports/${input.reportId}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'sensitive_reports', input.reportId), {
    status: input.status,
    priority: input.priority,
    assignedDepartment: input.assignedDepartment.slice(0, 80),
    assignedReviewerEmail: input.assignedReviewerEmail.trim().slice(0, 120),
    resolutionNotes: input.resolutionNotes.trim().slice(0, 2000),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'tracking_receipts', input.trackingId), {
    status: input.status,
    priority: input.priority,
    assignedDepartment: input.assignedDepartment.slice(0, 80),
    publicStatusNote:
      input.reporterSafeUpdate.trim().slice(0, 1000) ||
      `Confidential review status updated to ${input.status}. Details remain restricted to the assigned committee.`,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAnnouncements(): Promise<CampusAnnouncement[]> {
  const path = 'announcements';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        title: String(data.title ?? ''),
        body: String(data.body ?? ''),
        category: String(data.category ?? 'General'),
        department: String(data.department ?? 'Administration'),
        visibility: 'campus_public',
        isPinned: Boolean(data.isPinned),
        isDemo: Boolean(data.isDemo),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnnouncement(input: {
  title: string;
  body: string;
  category: string;
  department: string;
  isPinned: boolean;
}): Promise<void> {
  const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `announcements/${id}`;
  try {
    await setDoc(doc(db, 'announcements', id), {
      title: input.title.trim().slice(0, 140),
      body: input.body.trim().slice(0, 2000),
      category: input.category.slice(0, 60),
      department: input.department.slice(0, 80),
      visibility: 'campus_public',
      isPinned: input.isPinned,
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function checkCurrentUserAdminAccess(): Promise<{
  isAdmin: boolean;
  canViewSensitive: boolean;
  isSuperAdmin: boolean;
  profile: AdminProfile | null;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { isAdmin: false, canViewSensitive: false, isSuperAdmin: false, profile: null };
  }

  const isPrimaryAdmin =
    user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
    (Boolean(user.emailVerified) || user.uid === BOOTSTRAPPED_ADMIN_UID);

  if (isPrimaryAdmin) {
    return {
      isAdmin: true,
      canViewSensitive: true,
      isSuperAdmin: true,
      profile: {
        uid: user.uid,
        email: user.email || BOOTSTRAPPED_ADMIN_EMAIL,
        displayName: user.displayName || 'Super Administrator',
        role: 'super_admin',
        department: 'NMIET Central Administration',
        canViewSensitive: true,
        createdAtMs: Date.now(),
      },
    };
  }

  if (!user.emailVerified) {
    return { isAdmin: false, canViewSensitive: false, isSuperAdmin: false, profile: null };
  }

  try {
    const uidSnap = await getDoc(doc(db, 'admins', user.uid));
    if (uidSnap.exists()) {
      const d = uidSnap.data() as Record<string, unknown>;
      return {
        isAdmin: true,
        canViewSensitive: Boolean(d.canViewSensitive),
        isSuperAdmin: d.role === 'super_admin',
        profile: {
          uid: user.uid,
          email: String(d.email ?? user.email ?? ''),
          displayName: String(d.displayName ?? user.displayName ?? 'Admin'),
          role: (d.role as AdminProfile['role']) || 'department_admin',
          department: String(d.department ?? ''),
          canViewSensitive: Boolean(d.canViewSensitive),
          createdAtMs: toMillis(d.createdAt),
        },
      };
    }

    if (user.email) {
      const emailSnap = await getDoc(doc(db, 'authorized_emails', user.email));
      if (emailSnap.exists()) {
        const d = emailSnap.data() as Record<string, unknown>;
        return {
          isAdmin: true,
          canViewSensitive: Boolean(d.canViewSensitive),
          isSuperAdmin: d.role === 'super_admin',
          profile: {
            uid: user.uid,
            email: String(d.email ?? user.email),
            displayName: String(d.displayName ?? user.displayName ?? 'Staff Reviewer'),
            role: (d.role as AdminProfile['role']) || 'department_admin',
            department: String(d.department ?? ''),
            canViewSensitive: Boolean(d.canViewSensitive),
            createdAtMs: toMillis(d.createdAt),
          },
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
  }

  return { isAdmin: false, canViewSensitive: false, isSuperAdmin: false, profile: null };
}

export async function listAuthorizedEmails(): Promise<AdminProfile[]> {
  const path = 'authorized_emails';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: d.id,
        email: String(data.email ?? d.id),
        displayName: String(data.displayName ?? ''),
        role: (data.role as AdminProfile['role']) || 'department_admin',
        department: String(data.department ?? ''),
        canViewSensitive: Boolean(data.canViewSensitive),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAuthorizedEmail(input: {
  email: string;
  displayName: string;
  role: AdminProfile['role'];
  department: string;
  canViewSensitive: boolean;
}): Promise<void> {
  const cleanEmail = input.email.trim().toLowerCase();
  const path = `authorized_emails/${cleanEmail}`;
  try {
    await setDoc(doc(db, 'authorized_emails', cleanEmail), {
      email: cleanEmail,
      displayName: input.displayName.trim().slice(0, 100),
      role: input.role,
      department: input.department.trim().slice(0, 80),
      canViewSensitive: input.canViewSensitive,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAuthorizedEmail(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const path = `authorized_emails/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, 'authorized_emails', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDemoDataToFirestore(): Promise<number> {
  const sentinelRef = doc(db, 'demo_meta', 'seed_v1');
  try {
    const sentinel = await getDoc(sentinelRef);
    if (sentinel.exists() && sentinel.data()?.seeded === true) {
      return 0;
    }

    const batch1 = writeBatch(db);
    for (const r of DEMO_REPORTS.slice(0, 8)) {
      batch1.set(doc(db, 'reports', r.id), {
        trackingId: r.trackingId,
        title: r.title,
        description: r.description,
        reporterRole: r.reporterRole,
        reportType: r.reportType,
        category: r.category,
        subCategory: r.subCategory,
        locationBuilding: r.locationBuilding,
        classroomNumber: r.classroomNumber,
        department: r.department,
        academicYear: r.academicYear,
        division: r.division,
        attachmentDataUrl: '',
        attachmentName: '',
        status: r.status,
        priority: r.priority,
        assignedDepartment: r.assignedDepartment,
        resolutionNotes: r.resolutionNotes,
        mergedIntoId: '',
        aiCategory: r.aiCategory,
        aiSummary: r.aiSummary,
        aiPriorityReason: r.aiPriorityReason,
        aiSuggestedDepartment: r.aiSuggestedDepartment,
        aiDuplicateHint: r.aiDuplicateHint,
        aiModerationFlag: false,
        aiModerationReason: '',
        isSensitive: false,
        visibility: 'campus_public',
        isDemo: true,
        upvotes: r.upvotes,
        followUpPinHash: r.followUpPinHash,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1.set(doc(db, 'tracking_receipts', r.trackingId), {
        trackingId: r.trackingId,
        reportId: r.id,
        collectionType: 'standard',
        category: r.category,
        status: r.status,
        priority: r.priority,
        assignedDepartment: r.assignedDepartment,
        publicStatusNote: r.resolutionNotes || 'Demo report queued for campus maintenance review.',
        followUpPinHash: r.followUpPinHash,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();

    const batch2 = writeBatch(db);
    for (const sr of DEMO_SENSITIVE_REPORTS) {
      batch2.set(doc(db, 'sensitive_reports', sr.id), {
        trackingId: sr.trackingId,
        title: sr.title,
        description: sr.description,
        reporterRole: sr.reporterRole,
        category: sr.category,
        subCategory: sr.subCategory,
        locationBuilding: sr.locationBuilding,
        classroomNumber: sr.classroomNumber,
        department: sr.department,
        academicYear: sr.academicYear,
        division: sr.division,
        attachmentDataUrl: '',
        attachmentName: '',
        status: sr.status,
        priority: sr.priority,
        assignedDepartment: sr.assignedDepartment,
        assignedReviewerEmail: sr.assignedReviewerEmail,
        resolutionNotes: sr.resolutionNotes,
        aiCategory: sr.aiCategory,
        aiSummary: sr.aiSummary,
        aiPriorityReason: sr.aiPriorityReason,
        aiSuggestedDepartment: sr.aiSuggestedDepartment,
        aiModerationFlag: false,
        aiModerationReason: '',
        isSensitive: true,
        visibility: 'restricted_admin',
        isDemo: true,
        followUpPinHash: sr.followUpPinHash,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch2.set(doc(db, 'tracking_receipts', sr.trackingId), {
        trackingId: sr.trackingId,
        reportId: sr.id,
        collectionType: 'sensitive',
        category: sr.category,
        status: sr.status,
        priority: sr.priority,
        assignedDepartment: sr.assignedDepartment,
        publicStatusNote:
          'Received for confidential human review by authorized NMIET committee. Details remain sealed.',
        followUpPinHash: sr.followUpPinHash,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const ann of DEMO_ANNOUNCEMENTS) {
      batch2.set(doc(db, 'announcements', ann.id), {
        title: ann.title,
        body: ann.body,
        category: ann.category,
        department: ann.department,
        visibility: 'campus_public',
        isPinned: ann.isPinned,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch2.set(sentinelRef, {
      seeded: true,
      seededAt: serverTimestamp(),
    });
    await batch2.commit();

    return DEMO_REPORTS.length + DEMO_SENSITIVE_REPORTS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'demo_meta/seed_v1');
  }
}

export async function saveWeeklyAiInsight(summary: WeeklyAiSummary): Promise<void> {
  const id = `insight-${Date.now()}`;
  const path = `ai_insights/${id}`;
  try {
    await setDoc(doc(db, 'ai_insights', id), {
      periodLabel: summary.periodLabel.slice(0, 60),
      executiveSummary: summary.executiveSummary.slice(0, 2500),
      recurringClusters: summary.recurringClusters.slice(0, 10),
      recommendedActions: summary.recommendedActions.slice(0, 10),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSavedAiInsights(): Promise<WeeklyAiSummary[]> {
  const path = 'ai_insights';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        periodLabel: String(data.periodLabel ?? ''),
        executiveSummary: String(data.executiveSummary ?? ''),
        recurringClusters: Array.isArray(data.recurringClusters)
          ? (data.recurringClusters as string[])
          : [],
        recommendedActions: Array.isArray(data.recommendedActions)
          ? (data.recommendedActions as string[])
          : [],
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function exportAnonymizedReportsCsv(reports: CampusReport[]): void {
  const headers = [
    'Tracking ID',
    'Category',
    'Sub-Category',
    'Report Type',
    'Building',
    'Room/Area',
    'Department',
    'Priority',
    'Status',
    'Assigned Office',
    'AI Summary',
    'Resolution Notes',
    'Demo Record',
    'Submitted Date',
  ];

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = reports.map((r) => [
    r.trackingId,
    r.category,
    r.subCategory,
    r.reportType,
    r.locationBuilding,
    r.classroomNumber,
    r.department || 'Not specified',
    r.priority,
    r.status,
    r.assignedDepartment,
    r.aiSummary,
    r.resolutionNotes,
    r.isDemo ? 'Yes (Demo)' : 'No',
    new Date(r.createdAtMs).toISOString().slice(0, 10),
  ]);

  const csvContent = [headers.map(escapeCsv).join(','), ...rows.map((row) => row.map(escapeCsv).join(','))].join(
    '\n'
  );
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `campuscare-nmiet-anonymized-reports-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
