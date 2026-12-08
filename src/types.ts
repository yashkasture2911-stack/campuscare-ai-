export type UserRole = 'student' | 'teacher' | 'staff';

export type ReportType = 'complaint' | 'maintenance' | 'suggestion' | 'sensitive_concern';

export type ReportCategory =
  | 'Infrastructure'
  | 'Water and Hygiene'
  | 'Academic Issues'
  | 'Teacher and Faculty Feedback'
  | 'Student Welfare'
  | 'Staff Concerns'
  | 'Other Categories';

export type ReportStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed';

export type ReportPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type AppPage =
  | 'landing'
  | 'login'
  | 'roles'
  | 'submit'
  | 'track'
  | 'dashboard'
  | 'admin'
  | 'sensitive'
  | 'analytics'
  | 'about';

export interface PrnSessionUser {
  prn: string;
  role: UserRole;
  department: string;
  isDemo?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  prn: string;
  role: UserRole;
  department: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserSubmissionRef {
  trackingId: string;
  title: string;
  category: ReportCategory;
  isSensitive: boolean;
  createdAtMs: number;
}

export const CATEGORY_SUBCATEGORIES: Record<ReportCategory, string[]> = {
  Infrastructure: [
    'Broken fans',
    'Broken lights',
    'Projector problems',
    'Damaged benches',
    'Classroom maintenance',
    'Electrical problems',
  ],
  'Water and Hygiene': [
    'Drinking water shortage',
    'Water leakage',
    'Dirty water dispensers',
    'Washroom cleanliness',
    'Garbage disposal',
    'Campus cleanliness',
  ],
  'Academic Issues': [
    'Difficulty understanding lectures',
    'Syllabus-related concerns',
    'Timetable problems',
    'Lab session issues',
    'Classroom scheduling',
    'Academic communication',
  ],
  'Teacher and Faculty Feedback': [
    'Teaching-related concerns',
    'Communication difficulties',
    'Classroom management feedback',
    'Unfair treatment concerns',
    'Suggestions for teaching improvement',
  ],
  'Student Welfare': [
    'Bullying concerns',
    'Harassment reports',
    'Discrimination concerns',
    'Academic pressure',
    'Campus support requests',
  ],
  'Staff Concerns': [
    'Workplace facility problems',
    'Equipment issues',
    'Maintenance delays',
    'Work-related suggestions',
  ],
  'Other Categories': [
    'Canteen and food',
    'College transport',
    'Campus internet and Wi-Fi',
    'Administration',
    'Campus safety',
    'Other suggestions',
  ],
};

export const REPORT_STATUS_FLOW: ReportStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
];

export const NMIET_BUILDINGS = [
  'Main Academic Building (Block A)',
  'Engineering Annex (Block B)',
  'Computer & IT Wing (Block C)',
  'Workshop & Mechanical Block',
  'Central Library & Reading Hall',
  'Campus Canteen & Dining Hall',
  'Boys & Girls Hostel Zone',
  'College Bus & Transport Bay',
  'Administrative & Exam Cell Block',
  'Sports Ground & Open Courtyard',
] as const;

export const NMIET_DEPARTMENTS = [
  'Computer Engineering',
  'Information Technology',
  'Electronics & Telecommunication',
  'Mechanical Engineering',
  'First Year Engineering (FE)',
  'Administration & Registrar',
  'Estate & Maintenance',
  'IT & Network Cell',
  'Canteen & Mess Committee',
  'Transport Office',
  'Student Welfare Cell',
  'Internal Complaints Committee (ICC)',
] as const;

export const NMIET_ASSIGNABLE_OFFICES = [
  'Estate & Electrical Maintenance',
  'IT & Network Infrastructure Cell',
  'Water & Sanitation Services',
  'Academic Dean & Timetable Cell',
  'Computer Engineering Dept',
  'IT Engineering Dept',
  'Mechanical Engineering Dept',
  'E&TC Engineering Dept',
  'Canteen & Mess Committee',
  'Transport & Bus Cell',
  'Campus Security & Safety Office',
  'Student Welfare & Counseling Cell',
  'Internal Complaints Committee (ICC)',
  'Administration & Registrar Office',
] as const;

export interface CampusReport {
  id: string;
  trackingId: string;
  title: string;
  description: string;
  reporterRole: UserRole;
  reportType: 'complaint' | 'maintenance' | 'suggestion';
  category: ReportCategory;
  subCategory: string;
  locationBuilding: string;
  classroomNumber: string;
  department: string;
  academicYear: string;
  division: string;
  attachmentDataUrl: string;
  attachmentName: string;
  status: ReportStatus;
  priority: ReportPriority;
  assignedDepartment: string;
  resolutionNotes: string;
  mergedIntoId: string;
  aiCategory: string;
  aiSummary: string;
  aiPriorityReason: string;
  aiSuggestedDepartment: string;
  aiDuplicateHint: string;
  aiModerationFlag: boolean;
  aiModerationReason: string;
  isSensitive: false;
  visibility: 'campus_public';
  isDemo: boolean;
  upvotes: number;
  followUpPinHash: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SensitiveReport {
  id: string;
  trackingId: string;
  title: string;
  description: string;
  reporterRole: UserRole;
  category: ReportCategory;
  subCategory: string;
  locationBuilding: string;
  classroomNumber: string;
  department: string;
  academicYear: string;
  division: string;
  attachmentDataUrl: string;
  attachmentName: string;
  status: ReportStatus;
  priority: ReportPriority;
  assignedDepartment: string;
  assignedReviewerEmail: string;
  resolutionNotes: string;
  aiCategory: string;
  aiSummary: string;
  aiPriorityReason: string;
  aiSuggestedDepartment: string;
  aiModerationFlag: boolean;
  aiModerationReason: string;
  isSensitive: true;
  visibility: 'restricted_admin';
  isDemo: boolean;
  followUpPinHash: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TrackingReceipt {
  trackingId: string;
  reportId: string;
  collectionType: 'standard' | 'sensitive';
  category: ReportCategory;
  status: ReportStatus;
  priority: ReportPriority;
  assignedDepartment: string;
  publicStatusNote: string;
  followUpPinHash: string;
  isDemo: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FollowUpMessage {
  id: string;
  senderType: 'reporter' | 'admin';
  message: string;
  pinHash: string;
  createdAtMs: number;
}

export interface CampusAnnouncement {
  id: string;
  title: string;
  body: string;
  category: string;
  department: string;
  visibility: 'campus_public';
  isPinned: boolean;
  isDemo: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminProfile {
  uid?: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'sensitive_reviewer' | 'department_admin';
  department: string;
  canViewSensitive: boolean;
  createdAtMs: number;
}

export interface AiAnalysisResult {
  suggestedCategory: ReportCategory;
  suggestedSubCategory: string;
  summary: string;
  priority: ReportPriority;
  priorityReason: string;
  suggestedDepartment: string;
  duplicateMatchIds: string[];
  duplicateExplanation: string;
  moderationFlag: boolean;
  moderationReason: string;
  requiresHumanSensitiveReview: boolean;
}

export interface WeeklyAiSummary {
  id?: string;
  periodLabel: string;
  executiveSummary: string;
  recurringClusters: string[];
  recommendedActions: string[];
  createdAtMs?: number;
}
