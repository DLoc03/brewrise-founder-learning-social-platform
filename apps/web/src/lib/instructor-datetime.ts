/**
 * Instructor-area date/time formatting (Bước 1). VI is fixed
 * dd/MM/yyyy HH:mm (24h); EN keeps a readable locale format.
 * The shared formatDateTime elsewhere is intentionally untouched.
 * Values are instants (ISO with offset); display uses the viewer's
 * timezone and datetime-local round-trips through the same timezone,
 * so saving 13:00 and reloading still shows 13:00.
 */
export function formatInstructorDateTime(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (locale.startsWith("vi")) {
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  return date.toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

/** ISO instant -> datetime-local value in the viewer's timezone. */
export function toInstructorLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** datetime-local value (viewer timezone) -> ISO instant, or null. */
export function fromInstructorLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
