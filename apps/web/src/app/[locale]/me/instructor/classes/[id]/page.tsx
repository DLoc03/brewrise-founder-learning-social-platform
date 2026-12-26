import { notFound } from "next/navigation";
import { InstructorClassDetail } from "@/components/instructor-class-detail";

export default async function InstructorClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const classId = Number(id);
  if (!Number.isInteger(classId) || classId < 1) notFound();
  return (
    <main className="pb-6 pt-2 sm:pb-8">
      <div className="mt-2">
        <InstructorClassDetail classId={classId} />
      </div>
    </main>
  );
}
