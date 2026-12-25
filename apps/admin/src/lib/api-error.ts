/** API error carrying Laravel field-validation errors (422) to the form. */
export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string[]>;
  constructor(status: number, message: string, fieldErrors: Record<string, string[]> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export async function throwIfFailed(response: Response): Promise<void> {
  if (response.ok) return;
  let message = `Request failed: ${response.status}`;
  let fieldErrors: Record<string, string[]> = {};
  try {
    const data = (await response.clone().json()) as { message?: string; errors?: Record<string, string[]> };
    if (data.message) message = data.message;
    if (data.errors) fieldErrors = data.errors;
  } catch { /* non-JSON error body */ }
  throw new ApiError(response.status, message, fieldErrors);
}

export function fieldErrorsOf(error: unknown): Record<string, string> {
  if (error instanceof ApiError) {
    return Object.fromEntries(Object.entries(error.fieldErrors).map(([k, v]) => [k, v[0] ?? ""]));
  }
  return {};
}
