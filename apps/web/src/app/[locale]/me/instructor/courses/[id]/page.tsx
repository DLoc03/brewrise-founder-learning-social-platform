import { notFound } from "next/navigation";
import { InstructorCourseDetail } from "@/components/instructor-course-detail";

export default async function InstructorCourseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const courseId = Number(id);
  if (!Number.isInteger(courseId) || courseId < 1) notFound();
  return <InstructorCourseDetail courseId={courseId} />;
}
