import { throwIfFailed } from "./api-error";
export type Lesson = { id: number; title: string; content: string | null; sort_order: number };
export type Assignment = { id: number; title: string; instructions: string | null; required: boolean };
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
  content: string;
  status: string;
  submitted_at?: string;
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
export type Enrollment = {
  id: number;
  status: string;
  cohort: { id: number; name: string; learning_path: LearningPath & { modules: PathModule[] } };
  progress: Progress;
  completed_lesson_ids: number[];
  locked_lesson_ids?: number[];
  submissions: Submission[];
};

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.method && init.method !== "GET") {
    await fetch("/sanctum/csrf-cookie", { credentials: "same-origin" });
  }
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-XSRF-TOKEN": csrfToken(),
      "X-Requested-With": "XMLHttpRequest",
    },
    ...init,
  });
  await throwIfFailed(response);
  return (await response.json()) as T;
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
      submissions: Array.isArray(item.submissions) ? item.submissions : [],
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

export async function submitAssignment(enrollmentId: number, assignmentId: number, content: string): Promise<void> {
  await request(`/api/enrollments/${enrollmentId}/assignments/${assignmentId}/submit`, {
    method: "POST",
    body: JSON.stringify({ content }),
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
