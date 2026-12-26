import { notFound } from "next/navigation";
import { InstructorAssignmentDetail } from "@/components/instructor-assignment-detail";

export default async function InstructorAssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const assignmentId = Number(id);
  if (!Number.isInteger(assignmentId) || assignmentId < 1) notFound();
  return <InstructorAssignmentDetail assignmentId={assignmentId} />;
}
