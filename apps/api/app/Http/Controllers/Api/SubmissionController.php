<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Enrollment;
use App\Models\SubmissionAttachment;
use App\Models\SubmissionDraft;
use App\Services\ActingContext;
use App\Services\SubmissionContent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * A2 learner drafts and authorized attachment download.
 *
 * Drafts belong to the enrollment owner only, never count as attempts,
 * and never appear in the grading queue. Saving uses an optimistic
 * version: a stale save (another tab wrote first) is refused with 409
 * plus the current draft so the client can reconcile. Downloads are
 * served from the private disk only to the attachment owner, an
 * instructor of the submission's cohort acting in that organization,
 * or an organization admin (view-only) acting in that organization;
 * everyone else gets 404 so attachment ids cannot be probed.
 */
class SubmissionController extends Controller
{
    public function showDraft(Request $request, Enrollment $enrollment, Assignment $assignment): JsonResponse
    {
        $this->authorizeDraftOwner($request, $enrollment, $assignment);
        $draft = $this->draftFor($enrollment, $assignment);

        return response()->json(['draft' => $draft?->load('attachments')]);
    }

    public function saveDraft(Request $request, Enrollment $enrollment, Assignment $assignment, SubmissionContent $content): JsonResponse
    {
        $this->authorizeDraftOwner($request, $enrollment, $assignment);
        $request->validate([
            'content' => ['sometimes', 'nullable', 'string'],
            'content_format' => ['sometimes', 'nullable', 'in:plain,rich'],
            'content_blocks' => ['sometimes', 'nullable'],
            'links' => ['sometimes', 'nullable'],
            'version' => ['sometimes', 'nullable', 'integer', 'min:0'],
        ]);

        $draft = $this->draftFor($enrollment, $assignment);
        if ($draft && $request->filled('version') && (int) $request->input('version') !== $draft->version) {
            return response()->json([
                'message' => 'This draft was saved from another tab or device. Reload the latest draft before saving again.',
                'draft' => $draft->load('attachments'),
            ], 409);
        }

        $values = [
            'organization_id' => $enrollment->organization_id,
            'enrollment_id' => $enrollment->id,
            'assignment_id' => $assignment->id,
            'user_id' => $request->user()->id,
        ];
        if ($request->exists('content')) {
            $values['content'] = $request->input('content');
        }
        if ($request->exists('content_format')) {
            $values['content_format'] = $request->input('content_format') ?? 'plain';
        }
        if ($request->exists('content_blocks')) {
            $values['content_blocks'] = $content->normalizeArrayInput($request->input('content_blocks'), 'content_blocks');
            if ($values['content_blocks'] !== null && ! $request->exists('content_format')) {
                $values['content_format'] = 'rich';
            }
        }
        if ($request->exists('links')) {
            $links = $content->normalizeArrayInput($request->input('links'), 'links');
            // Draft links are validated now so autosave surfaces the
            // same field errors an official submission would.
            $values['links'] = $links === null ? null : $content->validateLinks($links);
        }

        if ($draft) {
            $values['version'] = $draft->version + 1;
            $draft->update($values);
        } else {
            $values['version'] = 1;
            $draft = SubmissionDraft::create($values);
        }

        return response()->json(['draft' => $draft->fresh()->load('attachments')]);
    }

    public function deleteDraft(Request $request, Enrollment $enrollment, Assignment $assignment, SubmissionContent $content): JsonResponse
    {
        $this->authorizeDraftOwner($request, $enrollment, $assignment);
        $draft = $this->draftFor($enrollment, $assignment);
        if (! $draft) {
            return response()->json(['deleted' => false]);
        }

        foreach ($draft->attachments as $attachment) {
            $content->deleteStoredFile($attachment);
            $attachment->delete();
        }
        $draft->delete();

        return response()->json(['deleted' => true]);
    }

    /** Upload one draft attachment (field `file`, or first of `files`). */
    public function storeDraftAttachment(Request $request, Enrollment $enrollment, Assignment $assignment, SubmissionContent $content): JsonResponse
    {
        $this->authorizeDraftOwner($request, $enrollment, $assignment);
        abort_unless(
            in_array('file', $assignment->submissionModeList(), true),
            422,
            'This assignment does not accept file submissions.'
        );

        $file = $request->file('file');
        if (! $file && is_array($request->file('files'))) {
            $file = $request->file('files')[0] ?? null;
        }
        if (! $file) {
            throw ValidationException::withMessages([
                'file' => ['Choose a file to attach.'],
            ]);
        }

        $draft = $this->draftFor($enrollment, $assignment)
            ?? SubmissionDraft::create([
                'organization_id' => $enrollment->organization_id,
                'enrollment_id' => $enrollment->id,
                'assignment_id' => $assignment->id,
                'user_id' => $request->user()->id,
                'version' => 1,
            ]);

        if ($draft->attachments()->count() + 1 > $assignment->fileCountCap()) {
            throw ValidationException::withMessages([
                'file' => ["Attach at most {$assignment->fileCountCap()} files to this submission."],
            ]);
        }

        $meta = $content->validateUpload($file, $assignment, 'file');
        $attachment = $content->storeUpload(
            $file, $meta, $enrollment->organization_id, $request->user()->id,
            submissionId: null, draftId: $draft->id,
        );

        return response()->json([
            'attachment' => $attachment,
            'draft' => $draft->fresh()->load('attachments'),
        ], 201);
    }

    public function deleteDraftAttachment(Request $request, Enrollment $enrollment, Assignment $assignment, SubmissionAttachment $attachment, SubmissionContent $content): JsonResponse
    {
        $this->authorizeDraftOwner($request, $enrollment, $assignment);
        $draft = $this->draftFor($enrollment, $assignment);
        abort_unless(
            $draft && $attachment->draft_id === $draft->id && $attachment->user_id === $request->user()->id,
            404
        );

        $content->deleteStoredFile($attachment);
        $attachment->delete();

        return response()->json([
            'deleted' => true,
            'draft' => $draft->fresh()->load('attachments'),
        ]);
    }

    public function download(Request $request, SubmissionAttachment $attachment, ActingContext $contexts, SubmissionContent $content): StreamedResponse
    {
        abort_unless($this->canDownload($request, $attachment, $contexts), 404);
        abort_unless($attachment->path && Storage::disk('local')->exists($attachment->path), 404);

        AuditLog::record($request->user(), $contexts->current($request), 'submission_attachment.downloaded', 'submission_attachment', $attachment->id, [
            'organization_id' => $attachment->organization_id,
            'submission_id' => $attachment->submission_id,
            'draft_id' => $attachment->draft_id,
            'original_name' => $attachment->original_name,
            'scan_status' => $attachment->scan_status,
        ]);

        return Storage::disk('local')->download(
            $attachment->path,
            $content->sanitizedDownloadName($attachment),
            [
                'Content-Type' => $attachment->mime,
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }

    private function canDownload(Request $request, SubmissionAttachment $attachment, ActingContext $contexts): bool
    {
        $user = $request->user();
        if ($attachment->user_id === $user->id) {
            return true;
        }

        $context = $contexts->current($request);
        if (($context['type'] ?? null) !== 'organization'
            || (int) ($context['organization_id'] ?? 0) !== $attachment->organization_id) {
            return false;
        }

        $role = $context['membership_role'] ?? null;
        $isActiveMember = $user->organizationMemberships()
            ->where('organization_id', $attachment->organization_id)
            ->where('membership_role', $role)
            ->where('status', 'active')
            ->exists();
        if (! $isActiveMember) {
            return false;
        }

        // Organization admins are view-only; downloading to view is allowed.
        if ($role === 'organization_admin') {
            return true;
        }

        // Instructors only for submissions from a cohort they teach;
        // draft attachments are never visible to instructors.
        return $role === 'instructor'
            && $attachment->submission !== null
            && $attachment->submission->enrollment->cohort->instructors()
                ->where('user_id', $user->id)->exists();
    }

    private function draftFor(Enrollment $enrollment, Assignment $assignment): ?SubmissionDraft
    {
        return SubmissionDraft::query()
            ->where('enrollment_id', $enrollment->id)
            ->where('assignment_id', $assignment->id)
            ->first();
    }

    private function authorizeDraftOwner(Request $request, Enrollment $enrollment, Assignment $assignment): void
    {
        abort_unless($enrollment->user_id === $request->user()->id, 403, 'The enrollment scope is not available.');
        abort_unless($assignment->organization_id === $enrollment->organization_id
            && $assignment->module?->learning_path_id === $enrollment->cohort->learning_path_id,
            403, 'The assignment scope is not available.');
    }
}
