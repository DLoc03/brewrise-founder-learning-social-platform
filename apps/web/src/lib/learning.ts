import { ApiError, throwIfFailed } from "./api-error";
import type { RichBlock } from "./rich-text";
export type Lesson = { id: number; title: string; content: string | null; sort_order: number };
export type LatePolicy = "allow_late" | "lock_after_due";
export type AssignmentStatus = "draft" | "published" | "archived";
/** A2 submission modes; an assignment accepts any mix of the three. */
export type SubmissionMode = "text" | "file" | "url";
export const SUBMISSION_MODES: SubmissionMode[] = ["text", "file", "url"];
/** System whitelist; instructors may only narrow it per assignment. */
export const FILE_TYPE_WHITELIST = [
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "txt", "md", "csv", "png", "jpg", "jpeg", "webp", "zip",
] as const;
export const DEFAULT_SUBMISSION_MODES: SubmissionMode[] = ["text", "file", "url"];
export const DEFAULT_MAX_FILE_SIZE_MB = 10;
export const DEFAULT_MAX_FILES = 5;
/** Approved system ceiling, even if an instructor asks for more. */
export const SYSTEM_MAX_FILE_SIZE_MB = 25;

/** A3 grading: pass/fail only, or a 0-100 score with a passing threshold. */
export type GradingMode = "pass_fail" | "score";
export const GRADING_MAX_SCORE = 100;
export const DEFAULT_PASSING_SCORE = 50;
export type RubricCriterion = { title: string; description?: string | null; max_score: number };
export type RubricScore = { title: string; max_score: number; score: number; comment?: string | null };
export type ReviewDecision = "approved" | "revision_requested";

/** One published grading (snapshot: later config edits never rewrite it). */
export type SubmissionReview = {
  id: number;
  decision: string;
  feedback: string | null;
  created_at?: string;
  instructor?: { id: number; name: string };
  /** A3 snapshot fields; absent/null on pre-A3 or pass_fail reviews. */
  score?: number | null;
  max_score?: number | null;
  passing_score?: number | null;
  rubric_scores?: RubricScore[] | null;
  override_reason?: string | null;
  regrade_reason?: string | null;
};

/** Grading config carried by an assignment payload (older payloads omit it). */
export type GradingConfig = {
  grading_mode?: GradingMode | null;
  max_score?: number | null;
  passing_score?: number | null;
  rubric?: RubricCriterion[] | null;
};

export function gradingModeOf(assignment: GradingConfig | null | undefined): GradingMode {
  return assignment?.grading_mode === "score" ? "score" : "pass_fail";
}
export function passingScoreOf(assignment: GradingConfig | null | undefined): number {
  const value = assignment?.passing_score;
  return typeof value === "number" && value >= 0 && value <= GRADING_MAX_SCORE ? value : DEFAULT_PASSING_SCORE;
}
export function rubricOf(assignment: GradingConfig | null | undefined): RubricCriterion[] {
  return (assignment?.rubric ?? []).filter(
    (item) => item && typeof item.title === "string" && typeof item.max_score === "number" && item.max_score > 0,
  );
}
export function rubricSum(rubric: RubricCriterion[]): number {
  return rubric.reduce((sum, item) => sum + (Number.isFinite(item.max_score) ? item.max_score : 0), 0);
}

/** Decision the score preselects; the instructor may override with a reason. */
export function suggestedDecision(score: number, passingScore: number): ReviewDecision {
  return score >= passingScore ? "approved" : "revision_requested";
}

export type Assignment = {
  id: number;
  title: string;
  instructions: string | null;
  required: boolean;
  /** A1 fields; optional so older payloads keep rendering. */
  status?: AssignmentStatus;
  sort_order?: number;
  due_at?: string | null;
  applied_due_at?: string | null;
  late_policy?: LatePolicy;
  max_attempts?: number | null;
  attempts_used?: number;
  attempts_left?: number | null;
  /** A2 fields; absent on older payloads means the approved defaults. */
  submission_modes?: SubmissionMode[] | null;
  allowed_file_types?: string[] | null;
  max_file_size_mb?: number | null;
  max_files?: number | null;
  /** A3 grading config; absent means pass_fail. */
  grading_mode?: GradingMode | null;
  max_score?: number | null;
  passing_score?: number | null;
  rubric?: RubricCriterion[] | null;
};

export function assignmentModes(assignment: Pick<Assignment, "submission_modes">): SubmissionMode[] {
  const modes = (assignment.submission_modes ?? []).filter((mode): mode is SubmissionMode =>
    SUBMISSION_MODES.includes(mode),
  );
  return modes.length > 0 ? modes : [...DEFAULT_SUBMISSION_MODES];
}

export function assignmentFileTypes(assignment: Pick<Assignment, "allowed_file_types">): string[] {
  const types = (assignment.allowed_file_types ?? [])
    .map((type) => type.toLowerCase().replace(/^\./, ""))
    .filter((type) => (FILE_TYPE_WHITELIST as readonly string[]).includes(type));
  return types.length > 0 ? types : [...FILE_TYPE_WHITELIST];
}

export function assignmentMaxFileSizeMb(assignment: Pick<Assignment, "max_file_size_mb">): number {
  const value = assignment.max_file_size_mb;
  return typeof value === "number" && value > 0 ? Math.min(value, SYSTEM_MAX_FILE_SIZE_MB) : DEFAULT_MAX_FILE_SIZE_MB;
}

export function assignmentMaxFiles(assignment: Pick<Assignment, "max_files">): number {
  const value = assignment.max_files;
  return typeof value === "number" && value > 0 ? value : DEFAULT_MAX_FILES;
}

export type SubmissionAttachment = {
  id: number;
  original_name: string;
  size: number;
  extension: string;
  mime?: string | null;
  /** Present when the API hands back a ready download link. */
  download_url?: string | null;
  url?: string | null;
};
export type SubmissionLink = { url: string; title?: string | null };

/**
 * Download link for an attachment: authorized endpoint, tenant-checked
 * server-side (owner, cohort instructor, or organization admin).
 */
export function attachmentDownloadUrl(attachment: SubmissionAttachment): string {
  const provided = attachment.download_url ?? attachment.url;
  if (provided) return provided;
  return `/api/submission-attachments/${attachment.id}/download`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}
export type PathModule = { id: number; title: string; summary: string | null; lessons: Lesson[]; assignments: Assignment[] };
export type LearningPath = {
  id: number;
  title: string;
  slug: string;
  summary: string | null;
  goal: string | null;
  attainable_gate: string | null;
  organization: { id: number; name: string; slug: string };
  modules?: PathModule[];
  cohorts?: Array<{
    id: number;
    name: string;
    status: string;
    starts_at?: string | null;
    instructors?: Array<{ id: number; user: { id: number; name: string } }>;
  }>;
  /** Long-term paid-course slots; absent means free in the current slice. */
  price_amount?: number | null;
  price_currency?: string | null;
  purchased?: boolean;
  modules_count?: number;
};
export type Progress = {
  lessons_total: number;
  lessons_completed: number;
  assignments_total: number;
  assignments_approved: number;
  percent: number;
  completed: boolean;
  /**
   * A3 completion integrity: a completion already recognized stays
   * recognized when new required content is added afterwards.
   * `current_percent` is coverage of today's curriculum (may be < 100)
   * and must be shown with the preserved completion, never alone.
   */
  completion_preserved?: boolean;
  new_required_count?: number;
  current_percent?: number;
  completed_at?: string | null;
  next_missing: { kind: string; id: number; title: string; module_title: string; submission_status?: string | null } | null;
};
export type Submission = {
  id: number;
  assignment_id: number;
  version: number;
  /** Nullable since A2: a file/URL-only submission has no text. */
  content: string | null;
  content_format?: "plain" | "rich" | null;
  content_blocks?: RichBlock[] | string | null;
  attachments?: SubmissionAttachment[];
  links?: SubmissionLink[];
  status: string;
  submitted_at?: string;
  is_late?: boolean;
  applied_due_at?: string | null;
  assignment?: {
    id: number;
    title: string;
    /** Present on grading-queue rows. */
    instructions?: string | null;
    required?: boolean;
    status?: AssignmentStatus;
    due_at?: string | null;
    late_policy?: LatePolicy;
    max_attempts?: number | null;
    submission_modes?: SubmissionMode[] | null;
    allowed_file_types?: string[] | null;
    max_file_size_mb?: number | null;
    max_files?: number | null;
    grading_mode?: GradingMode | null;
    max_score?: number | null;
    passing_score?: number | null;
    rubric?: RubricCriterion[] | null;
    module?: { id: number; title: string; learning_path_id: number; learning_path?: { id: number; title: string } };
  };
  user?: { id: number; name: string; email: string };
  enrollment?: { id: number; cohort?: { id: number; name: string; learning_path_id: number; learning_path?: { id: number; title: string } } };
  reviews?: SubmissionReview[];
  /** Grading queue: every attempt for this learner+assignment, oldest first, each with reviews. */
  attempt_history?: Submission[];
  attempts_used?: number;
  /** False for organization admins viewing the queue. */
  can_grade?: boolean;
};
export type GradingQueue = {
  submissions: Submission[];
  counts: { pending: number; approved: number; revision_requested: number; all: number };
  courses: Array<{ id: number; title: string; modules?: Array<{ id: number; title: string; assignments?: Array<{ id: number; title: string }> }> }>;
  can_manage?: boolean;
  acting_role?: "instructor" | "organization_admin";
};
export type GradingFilters = { status: string; courseId?: string; assignmentId?: string; search?: string };
/** A2 autosaved draft; never counts as an attempt, never graded. */
export type SubmissionDraft = {
  id?: number;
  assignment_id: number;
  content: string | null;
  content_format?: "plain" | "rich" | null;
  content_blocks?: RichBlock[] | string | null;
  links?: SubmissionLink[];
  attachments?: SubmissionAttachment[];
  version?: number;
  updated_at?: string | null;
};

export type Enrollment = {
  id: number;
  status: string;
  cohort: { id: number; name: string; learning_path: LearningPath & { modules: PathModule[] } };
  progress: Progress;
  completed_lesson_ids: number[];
  locked_lesson_ids?: number[];
  submissions: Submission[];
  drafts?: SubmissionDraft[];
  cohort_learners?: Array<{ id: number; name: string }>;
};

/** A1 instructor assignment management payloads. */
export type InstructorAssignment = {
  id: number;
  organization_id: number;
  path_module_id: number;
  title: string;
  instructions: string | null;
  required: boolean;
  sort_order: number;
  status: AssignmentStatus;
  due_at: string | null;
  late_policy: LatePolicy;
  max_attempts: number | null;
  submission_modes?: SubmissionMode[] | null;
  allowed_file_types?: string[] | null;
  max_file_size_mb?: number | null;
  max_files?: number | null;
  grading_mode?: GradingMode | null;
  max_score?: number | null;
  passing_score?: number | null;
  rubric?: RubricCriterion[] | null;
  published_at: string | null;
  archived_at: string | null;
  module: { id: number; title: string; learning_path_id: number; learning_path: { id: number; title: string } };
  submissions_count: number;
  cohort_deadlines: Array<{ id: number; cohort_id: number; due_at: string | null; cohort: { id: number; name: string } }>;
  cohorts: Array<{ id: number; name: string; learning_path_id?: number; status?: string; override_due_at?: string | null; applied_due_at?: string | null }>;
  learners_total?: number;
  learners_submitted_count?: number;
  learners_not_submitted_count?: number;
  /** Distinct-learner outcome counts (latest attempt unless noted). */
  approved_learners_count?: number;
  pending_learners_count?: number;
  revision_requested_learners_count?: number;
  counts?: {
    submissions: number;
    learners_total: number;
    learners_submitted: number;
    learners_not_submitted: number;
    approved_learners: number;
    pending_learners: number;
    revision_requested_learners: number;
    /** Gradeable-scope pending count; null for organization admins. */
    pending: number | null;
  };
  /** Default deadline; per-class applied deadlines live in cohorts[]. */
  applied_due_at?: string | null;
  earliest_cohort_due_at?: string | null;
  next_cohort_due_at?: string | null;
  /** Applied deadline for this class, present on the class-detail payload. */
  class_applied_due_at?: string | null;
  /** Class-scoped counts, present on the class-detail payload. */
  class_counts?: {
    learners_total: number;
    learners_submitted: number;
    learners_not_submitted: number;
    pending_learners: number;
    approved_learners: number;
    revision_requested_learners: number;
  };
  has_submissions?: boolean;
  /** Latest-attempt pending count in gradeable scope; null when viewer cannot grade. */
  pending_count?: number | null;
  can_manage?: boolean;
};
export type InstructorAssignmentDetailPayload = { assignment: InstructorAssignment; modules: InstructorModule[]; can_manage?: boolean };
export type InstructorModuleLesson = { id: number; title: string; sort_order: number; status?: string };
export type InstructorModule = {
  id: number;
  title: string;
  sort_order?: number;
  learning_path_id?: number;
  learning_path: { id: number; title: string };
  lessons?: InstructorModuleLesson[];
};
export type InstructorAssignmentsPayload = { assignments: InstructorAssignment[]; can_manage?: boolean; modules?: InstructorModule[] };
export type AssignmentInput = {
  path_module_id: number;
  title: string;
  instructions: string | null;
  required: boolean;
  sort_order: number;
  due_at: string | null;
  late_policy: LatePolicy;
  max_attempts: number | null;
  submission_modes: SubmissionMode[];
  allowed_file_types: string[];
  max_file_size_mb: number;
  max_files: number;
  /** A3 grading config; rubric criteria must sum to max_score (100). */
  grading_mode?: GradingMode;
  max_score?: number;
  passing_score?: number | null;
  rubric?: RubricCriterion[] | null;
};
export type CourseLearner = {
  enrollment_id: number;
  user: { id: number; name: string; email: string };
  course: { id: number; title: string | null };
  cohort: { id: number; name: string };
  enrollment_status: string;
  progress_percent: number;
  lessons_completed: number;
  lessons_total: number;
  assignments_approved: number;
  assignments_total: number;
  completed: boolean;
  completion_preserved?: boolean;
  new_required_count?: number;
  current_percent?: number;
  completed_at?: string | null;
  enrolled_at?: string | null;
  days_enrolled?: number | null;
  last_activity_at?: string | null;
  is_slow?: boolean;
  slow_reasons?: SlowReason[];
  overdue_assignments?: OverdueAssignment[];
  pending_submissions_count?: number;
};
export type CourseLearnersPayload = {
  courses: Array<{ id: number; title: string; cohorts: Array<{ id: number; name: string; status: string }> }>;
  learners: CourseLearner[];
  counts: { total: number; active: number; completed: number; slow?: number };
};
export type AssignmentLearner = {
  enrollment_id: number;
  user: { id: number; name: string; email: string };
  cohort: { id: number; name: string };
  enrollment_status: string;
  state: "submitted" | "not_submitted";
  attempts_used: number;
  latest_status: string | null;
  submitted_at: string | null;
  is_late: boolean;
  can_grade?: boolean;
  latest_submission_id?: number | null;
  applied_due_at?: string | null;
};

/**
 * Teaching-space read models (instructor Steps 2-6). Course = learning
 * path, class = cohort. Organization admins read everything with
 * can_manage=false; pending-review counts are gradeable-scope for
 * instructors and organization-wide for admins.
 *
 * Slow learner (server-computed): not completed AND (overdue required
 * published assignment not approved OR enrolled >= 14 days with exact
 * progress < 50% and no lesson/submission activity in 14 days).
 */
export type SlowReason = "overdue_assignment" | "inactive_low_progress";
export type OverdueAssignment = { id: number; title: string; applied_due_at: string | null };
export type InstructorLearner = {
  enrollment_id: number;
  user: { id: number; name: string; email: string };
  course: { id: number; title: string | null };
  cohort: { id: number; name: string };
  class: { id: number; name: string };
  enrollment_status: string;
  enrolled_at: string | null;
  days_enrolled: number | null;
  last_activity_at: string | null;
  progress_percent: number;
  lessons_completed: number;
  lessons_total: number;
  assignments_approved: number;
  assignments_total: number;
  completed: boolean;
  completion_preserved?: boolean;
  new_required_count?: number;
  current_percent?: number;
  completed_at?: string | null;
  is_slow: boolean;
  slow_reasons: SlowReason[];
  overdue_assignments: OverdueAssignment[];
  submissions_count: number;
  pending_submissions_count: number;
};
export type InstructorCourseCounts = {
  modules: number;
  lessons: number;
  assignments: number;
  published_assignments: number;
  draft_assignments: number;
  archived_assignments: number;
  classes: number;
  learners: number;
  active_learners: number;
  completed_learners: number;
  slow_learners: number;
  pending_reviews: number;
};
export type InstructorCourse = {
  id: number;
  organization_id: number;
  title: string;
  slug: string;
  summary: string | null;
  goal: string | null;
  attainable_gate: string | null;
  status: string;
  visibility: string;
  counts: InstructorCourseCounts;
  modules_count: number;
  lessons_count: number;
  assignments_count: number;
  classes_count: number;
  learners_count: number;
  completed_learners_count: number;
  slow_learners_count: number;
  pending_reviews_count: number;
  average_progress_percent: number;
  /** Present on course detail only. */
  modules?: Array<{
    id: number;
    title: string;
    summary: string | null;
    sort_order: number;
    lessons: Array<{ id: number; title: string; sort_order: number; status?: string }>;
    assignments: InstructorAssignment[];
  }>;
};
export type InstructorClassCounts = {
  learners: number;
  active_learners: number;
  completed_learners: number;
  slow_learners: number;
  /** Null when the instructor does not teach this class. */
  pending_reviews: number | null;
};
export type InstructorClass = {
  id: number;
  organization_id: number;
  learning_path_id: number;
  course_id: number;
  course: { id: number; title: string | null };
  name: string;
  slug: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  capacity: number | null;
  instructors: Array<{ id: number; user: { id: number; name: string | null } }>;
  teaches: boolean;
  can_grade: boolean;
  counts: InstructorClassCounts;
  learners_count: number;
  active_learners_count: number;
  completed_learners_count: number;
  slow_learners_count: number;
  pending_reviews_count: number | null;
  average_progress_percent: number;
};
export type InstructorTodo = {
  counts: {
    pending_reviews: number;
    overdue_assignments: number;
    upcoming_deadlines: number;
    slow_learners: number;
    draft_assignments: number;
  };
  pending_reviews: Array<{
    submission_id: number;
    assignment_id: number;
    assignment_title: string | null;
    course: { id: number | null; title: string | null };
    class: { id: number | null; name: string | null };
    cohort: { id: number | null; name: string | null };
    learner: { id: number; name: string; email: string } | null;
    enrollment_id: number;
    version: number;
    submitted_at: string | null;
    is_late: boolean;
    applied_due_at: string | null;
    can_grade: boolean;
  }>;
  overdue_assignments: InstructorDeadlineRow[];
  /** Applied deadlines within the next 14 days. */
  upcoming_deadlines: InstructorDeadlineRow[];
  slow_learners: InstructorLearner[];
  draft_assignments: Array<{
    assignment_id: number;
    title: string;
    course: { id: number | null; title: string | null };
    module: { id: number; title: string | null };
    updated_at: string | null;
  }>;
  can_manage?: boolean;
  acting_role?: "instructor" | "organization_admin";
};
export type InstructorDeadlineRow = {
  assignment_id: number;
  title: string;
  required: boolean;
  course: { id: number | null; title: string | null };
  class: { id: number; name: string };
  cohort: { id: number; name: string };
  applied_due_at: string;
  learners_total: number;
  learners_submitted: number;
  learners_approved: number;
  learners_not_approved: number;
};
export type InstructorOverviewCounts = {
  courses: number;
  classes: number;
  learners: number;
  active_learners: number;
  completed_learners: number;
  slow_learners: number;
  pending_reviews: number;
  overdue_assignments: number;
  upcoming_deadlines: number;
  draft_assignments: number;
  assignments: number;
  published_assignments: number;
  archived_assignments: number;
};
export type InstructorOverview = {
  overview: InstructorOverviewCounts;
  counts: InstructorOverviewCounts;
  courses: InstructorCourse[];
  classes: InstructorClass[];
  /** Capped at 20; counts.slow_learners is the full total. */
  slow_learners: InstructorLearner[];
  /** Lists capped at 20; todo.counts are full totals. */
  todo: InstructorTodo;
  can_manage: boolean;
  acting_role: "instructor" | "organization_admin";
};
export type InstructorCoursesPayload = {
  courses: InstructorCourse[];
  counts: { total: number };
  can_manage: boolean;
  acting_role: "instructor" | "organization_admin";
};
export type InstructorCourseDetail = {
  course: InstructorCourse;
  classes: InstructorClass[];
  learners: InstructorLearner[];
  slow_learners: InstructorLearner[];
  counts: InstructorCourseCounts;
  can_manage: boolean;
  acting_role: "instructor" | "organization_admin";
};
export type InstructorClassesPayload = {
  classes: InstructorClass[];
  courses: Array<{ id: number; title: string }>;
  counts: { total: number; learners: number; slow_learners: number };
  can_manage: boolean;
  acting_role: "instructor" | "organization_admin";
};
export type InstructorClassDetail = {
  class: InstructorClass;
  course: { id: number; title: string | null; slug: string | null; status: string | null };
  learners: InstructorLearner[];
  slow_learners: InstructorLearner[];
  assignments: InstructorAssignment[];
  counts: InstructorClassCounts;
  can_manage: boolean;
  acting_role: "instructor" | "organization_admin";
};

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.method && init.method !== "GET") {
    await fetch("/sanctum/csrf-cookie", { credentials: "same-origin" });
  }
  // Multipart bodies must keep the browser-generated boundary, so the JSON
  // content type is only set for non-FormData requests.
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      Accept: "application/json",
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      "X-XSRF-TOKEN": csrfToken(),
      "X-Requested-With": "XMLHttpRequest",
    },
  });
  await throwIfFailed(response);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function fetchPaths(): Promise<LearningPath[]> {
  const data = await request<{ learning_paths?: LearningPath[] }>("/api/learning-paths");
  const paths = Array.isArray(data?.learning_paths) ? data.learning_paths : [];
  return paths.filter((path) => path && typeof path.id === "number" && path.organization?.name);
}

export async function fetchPath(id: number): Promise<LearningPath> {
  const data = await request<{ learning_path: LearningPath }>(`/api/learning-paths/${id}`);
  return data.learning_path;
}

export async function fetchMyLearning(): Promise<Enrollment[]> {
  const data = await request<{ enrollments?: Enrollment[] }>("/api/learning/my");
  const enrollments = Array.isArray(data?.enrollments) ? data.enrollments : [];
  // Drop malformed rows and default progress so one bad record cannot white-screen the hub.
  return enrollments
    .filter((item) => item?.cohort?.learning_path?.organization?.name)
    .map((item) => ({
      ...item,
      progress: item.progress ?? {
        lessons_total: 0, lessons_completed: 0, assignments_total: 0,
        assignments_approved: 0, percent: 0, completed: false, next_missing: null,
      },
      completed_lesson_ids: Array.isArray(item.completed_lesson_ids) ? item.completed_lesson_ids : [],
      submissions: (Array.isArray(item.submissions) ? item.submissions : []).map((submission) => ({
        ...submission,
        attachments: Array.isArray(submission.attachments) ? submission.attachments : [],
        links: Array.isArray(submission.links) ? submission.links : [],
      })),
      drafts: Array.isArray(item.drafts) ? item.drafts : [],
    }));
}

export async function enroll(cohortId: number): Promise<void> {
  await request(`/api/cohorts/${cohortId}/enroll`, { method: "POST" });
}

export async function completeLesson(enrollmentId: number, lessonId: number): Promise<Progress> {
  const data = await request<{ progress: Progress }>(
    `/api/enrollments/${enrollmentId}/lessons/${lessonId}/complete`,
    { method: "POST" },
  );
  return data.progress;
}

export type SubmitAssignmentInput = {
  content: string;
  contentFormat: "plain" | "rich";
  contentBlocks: RichBlock[];
  links: SubmissionLink[];
  /** Files not yet uploaded as draft attachments. */
  files: File[];
  /** Draft attachments to attach officially (listed files + editor images). */
  draftAttachmentIds: number[];
};

/** A2 submit is always multipart; blocks/links travel as JSON strings. */
export async function submitAssignment(
  enrollmentId: number,
  assignmentId: number,
  input: SubmitAssignmentInput,
): Promise<void> {
  const body = new FormData();
  body.append("content", input.content);
  body.append("content_format", input.contentFormat);
  body.append("content_blocks", JSON.stringify(input.contentBlocks));
  body.append("links", JSON.stringify(input.links));
  for (const file of input.files) body.append("files[]", file);
  for (const id of input.draftAttachmentIds) body.append("draft_attachment_ids[]", String(id));
  await request(`/api/enrollments/${enrollmentId}/assignments/${assignmentId}/submit`, {
    method: "POST",
    body,
  });
}

function draftPath(enrollmentId: number, assignmentId: number): string {
  return `/api/enrollments/${enrollmentId}/assignments/${assignmentId}/draft`;
}

function unwrapDraft(data: unknown, assignmentId: number): SubmissionDraft | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  const draft = (record.draft ?? record) as Record<string, unknown> | null;
  if (!draft || typeof draft !== "object") return null;
  if (draft.content === undefined && draft.content_blocks === undefined && draft.links === undefined) return null;
  return {
    id: typeof draft.id === "number" ? draft.id : undefined,
    assignment_id: typeof draft.assignment_id === "number" ? draft.assignment_id : assignmentId,
    content: typeof draft.content === "string" ? draft.content : null,
    content_format: draft.content_format === "rich" ? "rich" : "plain",
    content_blocks: (draft.content_blocks as SubmissionDraft["content_blocks"]) ?? null,
    links: Array.isArray(draft.links) ? (draft.links as SubmissionLink[]) : [],
    attachments: Array.isArray(draft.attachments) ? (draft.attachments as SubmissionAttachment[]) : [],
    version: typeof draft.version === "number" ? draft.version : undefined,
    updated_at: typeof draft.updated_at === "string" ? draft.updated_at : null,
  };
}

/** Null when no draft exists yet (404 or an empty payload). */
export async function fetchSubmissionDraft(
  enrollmentId: number,
  assignmentId: number,
): Promise<SubmissionDraft | null> {
  try {
    const data = await request<unknown>(draftPath(enrollmentId, assignmentId));
    return unwrapDraft(data, assignmentId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export type SaveDraftInput = {
  content: string;
  contentFormat: "plain" | "rich";
  contentBlocks: RichBlock[];
  links: SubmissionLink[];
  version?: number;
};

/** Autosave; `version` is the optimistic-lock token from the last load/save. */
export async function saveSubmissionDraft(
  enrollmentId: number,
  assignmentId: number,
  input: SaveDraftInput,
): Promise<SubmissionDraft | null> {
  const data = await request<unknown>(draftPath(enrollmentId, assignmentId), {
    method: "PUT",
    body: JSON.stringify({
      content: input.content,
      content_format: input.contentFormat,
      content_blocks: input.contentBlocks,
      links: input.links,
      version: input.version ?? null,
    }),
  });
  return unwrapDraft(data, assignmentId);
}

export async function deleteSubmissionDraft(enrollmentId: number, assignmentId: number): Promise<void> {
  await request(draftPath(enrollmentId, assignmentId), { method: "DELETE" });
}

function unwrapAttachment(data: unknown): SubmissionAttachment {
  const record = (data ?? {}) as Record<string, unknown>;
  const attachment = (record.attachment ?? record) as Record<string, unknown>;
  return {
    id: Number(attachment.id),
    original_name: typeof attachment.original_name === "string" ? attachment.original_name : "file",
    size: typeof attachment.size === "number" ? attachment.size : 0,
    extension: typeof attachment.extension === "string" ? attachment.extension : "",
    mime: typeof attachment.mime === "string" ? attachment.mime : null,
    download_url: typeof attachment.download_url === "string" ? attachment.download_url : null,
    url: typeof attachment.url === "string" ? attachment.url : null,
  };
}

/** Upload one file (or editor image) onto the draft; counts toward max_files. */
export async function uploadDraftAttachment(
  enrollmentId: number,
  assignmentId: number,
  file: File,
): Promise<SubmissionAttachment> {
  const body = new FormData();
  body.append("file", file);
  const data = await request<unknown>(`${draftPath(enrollmentId, assignmentId)}/attachments`, {
    method: "POST",
    body,
  });
  return unwrapAttachment(data);
}

export async function deleteDraftAttachment(
  enrollmentId: number,
  assignmentId: number,
  attachmentId: number,
): Promise<void> {
  await request(`${draftPath(enrollmentId, assignmentId)}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

export async function fetchInstructorQueue(filters: GradingFilters = { status: "pending" }): Promise<GradingQueue> {
  const params = new URLSearchParams({ status: filters.status });
  if (filters.courseId) params.set("course_id", filters.courseId);
  if (filters.assignmentId) params.set("assignment_id", filters.assignmentId);
  if (filters.search) params.set("search", filters.search);
  return request<GradingQueue>(`/api/instructor/submissions?${params.toString()}`);
}

export type ReviewSubmissionInput = {
  decision: ReviewDecision;
  feedback: string;
  /** Score mode only; omit/null for pass_fail. */
  score?: number | null;
  rubricScores?: RubricScore[] | null;
  /** Required when the decision contradicts the score threshold. */
  overrideReason?: string | null;
  /** Required when re-grading an already graded submission. */
  regradeReason?: string | null;
  /** Stable per publish attempt until it succeeds (double-submit guard). */
  idempotencyKey?: string;
};

export async function reviewSubmission(submissionId: number, input: ReviewSubmissionInput): Promise<void> {
  await request(`/api/instructor/submissions/${submissionId}/review`, {
    method: "POST",
    body: JSON.stringify({
      decision: input.decision,
      feedback: input.feedback || null,
      score: input.score ?? null,
      rubric_scores: input.rubricScores ?? null,
      override_reason: input.overrideReason?.trim() || null,
      regrade_reason: input.regradeReason?.trim() || null,
      idempotency_key: input.idempotencyKey ?? null,
    }),
  });
}

/** A3 grading draft: private to its instructor, version-checked on save. */
export type ReviewDraft = {
  decision: ReviewDecision | null;
  feedback: string | null;
  score: number | null;
  rubric_scores: RubricScore[] | null;
  override_reason: string | null;
  version?: number;
  updated_at?: string | null;
};

function unwrapReviewDraft(data: unknown): ReviewDraft | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  const draft = (record.draft ?? record.review_draft ?? record) as Record<string, unknown> | null;
  if (!draft || typeof draft !== "object") return null;
  if (
    draft.decision === undefined && draft.feedback === undefined &&
    draft.score === undefined && draft.rubric_scores === undefined
  ) return null;
  return {
    decision: draft.decision === "approved" || draft.decision === "revision_requested" ? draft.decision : null,
    feedback: typeof draft.feedback === "string" ? draft.feedback : null,
    score: typeof draft.score === "number" ? draft.score : null,
    rubric_scores: Array.isArray(draft.rubric_scores) ? (draft.rubric_scores as RubricScore[]) : null,
    override_reason: typeof draft.override_reason === "string" ? draft.override_reason : null,
    version: typeof draft.version === "number" ? draft.version : undefined,
    updated_at: typeof draft.updated_at === "string" ? draft.updated_at : null,
  };
}

/** Null when no draft exists yet (404 or an empty payload). */
export async function fetchReviewDraft(submissionId: number): Promise<ReviewDraft | null> {
  try {
    return unwrapReviewDraft(await request<unknown>(`/api/instructor/submissions/${submissionId}/review-draft`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export type SaveReviewDraftInput = {
  decision: ReviewDecision | null;
  feedback: string;
  score: number | null;
  rubricScores: RubricScore[] | null;
  overrideReason: string | null;
  version?: number;
};

/** Autosave; throws ApiError 409 when another session saved first. */
export async function saveReviewDraft(submissionId: number, input: SaveReviewDraftInput): Promise<ReviewDraft | null> {
  const data = await request<unknown>(`/api/instructor/submissions/${submissionId}/review-draft`, {
    method: "PUT",
    body: JSON.stringify({
      decision: input.decision,
      feedback: input.feedback || null,
      score: input.score,
      rubric_scores: input.rubricScores,
      override_reason: input.overrideReason?.trim() || null,
      version: input.version ?? null,
    }),
  });
  return unwrapReviewDraft(data);
}

export async function deleteReviewDraft(submissionId: number): Promise<void> {
  await request(`/api/instructor/submissions/${submissionId}/review-draft`, { method: "DELETE" });
}

/** A3 class gradebook: learners x assignments, latest effective result. */
export type GradebookResult = {
  status: string;
  score: number | null;
  max_score: number | null;
  passing_score: number | null;
  attempts: number;
};
export type Gradebook = {
  assignments: Array<{
    id: number;
    title: string;
    grading_mode?: GradingMode | null;
    max_score?: number | null;
    passing_score?: number | null;
    required?: boolean;
    status?: AssignmentStatus;
  }>;
  learners: Array<{
    user_id: number;
    name: string;
    email: string;
    enrollment_id: number;
    results: Record<string, GradebookResult>;
  }>;
  can_grade: boolean;
};

export async function fetchClassGradebook(cohortId: number): Promise<Gradebook> {
  const data = await request<Gradebook>(`/api/instructor/classes/${cohortId}/gradebook`);
  return {
    assignments: Array.isArray(data?.assignments) ? data.assignments : [],
    learners: Array.isArray(data?.learners) ? data.learners : [],
    can_grade: data?.can_grade ?? false,
  };
}

export async function fetchInstructorAssignments(): Promise<InstructorAssignmentsPayload> {
  const data = await request<InstructorAssignmentsPayload>("/api/instructor/assignments");
  return { assignments: Array.isArray(data?.assignments) ? data.assignments : [], can_manage: data?.can_manage, modules: Array.isArray(data?.modules) ? data.modules : [] };
}

export async function fetchInstructorAssignment(id: number): Promise<InstructorAssignmentDetailPayload> {
  const data = await request<InstructorAssignmentDetailPayload>(`/api/instructor/assignments/${id}`);
  return { assignment: data.assignment, modules: Array.isArray(data?.modules) ? data.modules : [], can_manage: data?.can_manage };
}

/** Per-tab save: only the fields of that tab are sent (absent != null). */
export async function patchInstructorAssignment(id: number, input: Partial<AssignmentInput>): Promise<InstructorAssignment> {
  const data = await request<{ assignment: InstructorAssignment }>(`/api/instructor/assignments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return data.assignment;
}

export async function createInstructorAssignment(input: AssignmentInput): Promise<InstructorAssignment> {
  const data = await request<{ assignment: InstructorAssignment }>("/api/instructor/assignments", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.assignment;
}

export async function updateInstructorAssignment(id: number, input: AssignmentInput): Promise<InstructorAssignment> {
  const data = await request<{ assignment: InstructorAssignment }>(`/api/instructor/assignments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return data.assignment;
}

export async function transitionInstructorAssignment(
  id: number,
  action: "publish" | "archive" | "reopen",
): Promise<InstructorAssignment> {
  const data = await request<{ assignment: InstructorAssignment }>(`/api/instructor/assignments/${id}/${action}`, {
    method: "POST",
  });
  return data.assignment;
}

export type OrderEntry = { id: number; sort_order: number };

async function putOrder(url: string, field: string, ids: number[]): Promise<OrderEntry[]> {
  const data = await request<{ order: OrderEntry[] }>(url, {
    method: "PUT",
    body: JSON.stringify({ [field]: ids }),
  });
  return Array.isArray(data?.order) ? data.order : ids.map((id, index) => ({ id, sort_order: index + 1 }));
}

/** Mẫu A ordering: complete ordered id list per scope, server renumbers 1..n. */
export function reorderModuleAssignments(moduleId: number, assignmentIds: number[]): Promise<OrderEntry[]> {
  return putOrder(`/api/instructor/modules/${moduleId}/assignments/order`, "assignment_ids", assignmentIds);
}

export function reorderModuleLessons(moduleId: number, lessonIds: number[]): Promise<OrderEntry[]> {
  return putOrder(`/api/instructor/modules/${moduleId}/lessons/order`, "lesson_ids", lessonIds);
}

export function reorderPathModules(pathId: number, moduleIds: number[]): Promise<OrderEntry[]> {
  return putOrder(`/api/instructor/paths/${pathId}/modules/order`, "module_ids", moduleIds);
}

export async function deleteInstructorAssignment(id: number): Promise<void> {
  await request(`/api/instructor/assignments/${id}`, { method: "DELETE" });
}

export async function setCohortDeadline(
  assignmentId: number,
  cohortId: number,
  dueAt: string | null,
): Promise<InstructorAssignment> {
  const data = await request<{ assignment: InstructorAssignment }>(
    `/api/instructor/assignments/${assignmentId}/cohort-deadlines/${cohortId}`,
    { method: "PUT", body: JSON.stringify({ due_at: dueAt }) },
  );
  return data.assignment;
}

export async function fetchAssignmentLearners(
  assignmentId: number,
  filters: { search?: string; cohortId?: string; state?: string } = {},
): Promise<AssignmentLearner[]> {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.cohortId) params.set("cohort_id", filters.cohortId);
  if (filters.state) params.set("state", filters.state);
  const query = params.toString();
  const data = await request<{ learners?: AssignmentLearner[] }>(
    `/api/instructor/assignments/${assignmentId}/learners${query ? `?${query}` : ""}`,
  );
  return Array.isArray(data?.learners) ? data.learners : [];
}

export async function fetchCourseLearners(
  filters: { search?: string; courseId?: string; cohortId?: string; status?: string } = {},
): Promise<CourseLearnersPayload> {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.courseId) params.set("learning_path_id", filters.courseId);
  if (filters.cohortId) params.set("cohort_id", filters.cohortId);
  if (filters.status) params.set("status", filters.status);
  const query = params.toString();
  const data = await request<CourseLearnersPayload>(`/api/instructor/learners${query ? `?${query}` : ""}`);
  return {
    courses: Array.isArray(data?.courses) ? data.courses : [],
    learners: Array.isArray(data?.learners) ? data.learners : [],
    counts: data?.counts ?? { total: 0, active: 0, completed: 0 },
  };
}

export async function fetchInstructorOverview(): Promise<InstructorOverview> {
  return request<InstructorOverview>("/api/instructor/overview");
}

/** Full todo lists; the overview payload carries a capped preview. */
export async function fetchInstructorTodo(): Promise<InstructorTodo> {
  return request<InstructorTodo>("/api/instructor/todo");
}

export async function fetchInstructorCourses(): Promise<InstructorCoursesPayload> {
  const data = await request<InstructorCoursesPayload>("/api/instructor/courses");
  return { ...data, courses: Array.isArray(data?.courses) ? data.courses : [] };
}

export async function fetchInstructorCourse(id: number): Promise<InstructorCourseDetail> {
  return request<InstructorCourseDetail>(`/api/instructor/courses/${id}`);
}

export async function fetchInstructorClasses(
  filters: { courseId?: string; search?: string; status?: string } = {},
): Promise<InstructorClassesPayload> {
  const params = new URLSearchParams();
  if (filters.courseId) params.set("course_id", filters.courseId);
  if (filters.search) params.set("search", filters.search);
  if (filters.status) params.set("status", filters.status);
  const query = params.toString();
  const data = await request<InstructorClassesPayload>(`/api/instructor/classes${query ? `?${query}` : ""}`);
  return {
    ...data,
    classes: Array.isArray(data?.classes) ? data.classes : [],
    courses: Array.isArray(data?.courses) ? data.courses : [],
  };
}

export async function fetchInstructorClass(id: number): Promise<InstructorClassDetail> {
  return request<InstructorClassDetail>(`/api/instructor/classes/${id}`);
}
