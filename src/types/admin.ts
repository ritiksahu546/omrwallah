export type PlatformRole = 'super_admin' | 'institute_admin' | 'teacher' | 'student';

export type PublicationStatus = 'published' | 'draft' | 'archived';

export type ExamMode = 'omr' | 'cbt' | 'mock' | 'pyq';

export interface AdminRecord {
  uid: string;
  email?: string;
  displayName?: string;
  role: 'super_admin';
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  hindiName: string;
  slug: string;
  description: string;
  icon: string;
  displayOrder: number;
  seoTitle: string;
  metaDescription: string;
  status: PublicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ExamRecord {
  id: string;
  name: string;
  hindiName: string;
  englishName: string;
  shortName: string;
  slug: string;
  categoryId: string;
  description: string;
  icon: string;
  featuredImage: string;
  supportedModes: ExamMode[];
  subjects: string[];
  defaultDurationMinutes: number;
  defaultMarkingCorrect: number;
  defaultMarkingWrong: number;
  seoTitle: string;
  metaDescription: string;
  displayOrder: number;
  status: PublicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action:
    | 'category.create'
    | 'category.update'
    | 'category.status'
    | 'category.delete'
    | 'exam.create'
    | 'exam.update'
    | 'exam.status'
    | 'exam.delete'
    | 'paper.create'
    | 'paper.update'
    | 'paper.publish'
    | 'paper.unpublish'
    | 'paper.archive'
    | 'paper.delete'
    | 'question.create'
    | 'question.update'
    | 'question.status'
    | 'question.delete'
    | 'import.commit'
    | 'import.rollback'
    | 'cbt_paper.create'
    | 'cbt_paper.update'
    | 'cbt_paper.publish'
    | 'cbt_paper.unpublish'
    | 'cbt_paper.archive'
    | 'cbt_paper.delete'
    | 'mock_test.create'
    | 'mock_test.update'
    | 'mock_test.publish'
    | 'mock_test.unpublish'
    | 'mock_test.archive'
    | 'mock_test.delete'
    | 'settings.update'
    | 'catalog.seed_reset'
    | 'system.seed_initial'
    | 'rescue_sync.completed'
    | 'admin.login';
  entityType:
    | 'category'
    | 'exam'
    | 'paper'
    | 'question'
    | 'import'
    | 'cbt_paper'
    | 'mock_test'
    | 'settings'
    | 'auth'
    | 'catalog'
    | 'cms';
  entityId: string;
  summary: string;
  timestamp: string;
}

export interface PlatformSettingsRecord {
  siteTitle: string;
  tagline: string;
  defaultSeoTitle: string;
  defaultMetaDescription: string;
  canonicalBaseUrl: string;
  supportEmail: string;
  announcementBanner: string;
  announcementEnabled: boolean;
  updatedAt: string;
}

export interface AdminDashboardStats {
  totalCategories: number;
  publishedCategories: number;
  totalExams: number;
  publishedExams: number;
  totalPapers: number;
  publishedPapers: number;
  draftPapers: number;
  omrPapers: number;
  cbtPapers: number;
  mockTests: number;
  questionBankCount: number;
  registeredStudents: number;
  completedAttempts: number;
}
