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
  assignment?: { id: number; title: string; module?: { id: number; title: string; learning_path_id: number } };
  user?: { id: number; name: string; email: string };
  enrollment?: { id: number; cohort?: { id: number; name: string; learning_path_id: number; learning_path?: { id: number; title: string } } };
  reviews?: Array<{ id: number; decision: string; feedback: string | null; instructor?: { id: number; name: string } }>;
};
export type GradingQueue = {
  submissions: Submission[];
  counts: { pending: number; approved: number; revision_requested: number; all: number };
  courses: Array<{ id: number; title: string; modules?: Array<{ id: number; title: string; assignments?: Array<{ id: number; title: string }> }> }>;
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
  published_at: string | null;
  archived_at: string | null;
  module: { id: number; title: string; learning_path_id: number; learning_path: { id: number; title: string } };
  submissions_count: number;
  cohort_deadlines: Array<{ id: number; cohort_id: number; due_at: string | null; cohort: { id: number; name: string } }>;
  cohorts: Array<{ id: number; name: string; learning_path_id?: number; status?: string; override_due_at?: string | null; applied_due_at?: string | null }>;
  learners_submitted_count?: number;
  learners_not_submitted_count?: number;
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
};
export type CourseLearnersPayload = {
  courses: Array<{ id: number; title: string; cohorts: Array<{ id: number; name: string; status: string }> }>;
  learners: CourseLearner[];
  counts: { total: number; active: number; completed: number };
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

export async function reviewSubmission(submissionId: number, decision: string, feedback: string): Promise<void> {
  await request(`/api/instructor/submissions/${submissionId}/review`, {
    method: "POST",
    body: JSON.stringify({ decision, feedback: feedback || null }),
  });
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
