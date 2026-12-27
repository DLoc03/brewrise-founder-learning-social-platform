<?php

use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\LearningPath;
use App\Models\Organization;
use App\Models\Submission;
use App\Models\SubmissionAttachment;
use App\Models\SubmissionDraft;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->withHeaders(['Origin' => 'http://localhost:3003', 'Referer' => 'http://localhost:3003/en']);
    Storage::fake('local');
});

/** Tenant: one module/lesson/published assignment, instructor, org admin, two learners. */
function makeA2Tenant(string $suffix = ''): array
{
    $organization = Organization::create(['name' => 'Anchor'.$suffix, 'slug' => 'anchor'.$suffix, 'status' => 'approved']);
    $path = LearningPath::create([
        'organization_id' => $organization->id, 'title' => 'Founder Path'.$suffix, 'slug' => 'founder-path'.$suffix,
        'status' => 'published', 'visibility' => 'public', 'attainable_gate' => 'founder_ready',
    ]);
    $module = $path->modules()->create(['organization_id' => $organization->id, 'title' => 'Module 1', 'sort_order' => 1]);
    $lesson = $module->lessons()->create(['organization_id' => $organization->id, 'title' => 'Lesson 1', 'content' => 'C', 'sort_order' => 1]);
    $assignment = $module->assignments()->create([
        'organization_id' => $organization->id, 'title' => 'Assignment 1', 'instructions' => 'Do it.',
        'sort_order' => 1, 'required' => true, 'status' => 'published',
    ]);
    $cohort = Cohort::create(['organization_id' => $organization->id, 'learning_path_id' => $path->id, 'name' => 'Cohort 1', 'slug' => 'cohort-1'.$suffix, 'status' => 'open']);

    $mkUser = function (string $name, string $email, string $role) use ($organization) {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
        $user->profile()->create([]);
        $user->roleProfiles()->create(['role' => $role, 'status' => 'active', 'verification_status' => 'confirmed', 'current_gate' => 'starting']);
        if (in_array($role, ['instructor', 'organization_admin'], true)) {
            $user->organizationMemberships()->create(['organization_id' => $organization->id, 'membership_role' => $role, 'status' => 'active']);
        }

        return $user;
    };

    $instructor = $mkUser('Instructor', 'instructor'.$suffix.'@brewrise.test', 'instructor');
    $cohort->instructors()->create(['organization_id' => $organization->id, 'user_id' => $instructor->id]);
    $orgAdmin = $mkUser('Org Admin', 'admin'.$suffix.'@brewrise.test', 'organization_admin');
    $learner = $mkUser('Learner One', 'learner'.$suffix.'@brewrise.test', 'learner');
    $learner2 = $mkUser('Learner Two', 'learner2'.$suffix.'@brewrise.test', 'learner');
    $enrollment = Enrollment::create(['organization_id' => $organization->id, 'cohort_id' => $cohort->id, 'user_id' => $learner->id, 'status' => 'active', 'enrolled_at' => now()]);
    $enrollment2 = Enrollment::create(['organization_id' => $organization->id, 'cohort_id' => $cohort->id, 'user_id' => $learner2->id, 'status' => 'active', 'enrolled_at' => now()]);

    return compact('organization', 'path', 'module', 'lesson', 'assignment', 'cohort', 'instructor', 'orgAdmin', 'learner', 'learner2', 'enrollment', 'enrollment2');
}

function a2ActAs($case, User $user, Organization $organization, string $role): void
{
    $case->actingAs($user)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $organization->id, 'membership_role' => $role])
        ->assertOk();
}

function a2CompleteLesson(array $t): void
{
    $t['enrollment']->lessonProgress()->create([
        'organization_id' => $t['organization']->id, 'lesson_id' => $t['lesson']->id,
        'user_id' => $t['learner']->id, 'status' => 'completed', 'completed_at' => now(),
    ]);
}

function a2SubmitUrl(array $t): string
{
    return "/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit";
}

function a2DraftUrl(array $t): string
{
    return "/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/draft";
}

/** Real temp file so MIME is read from contents, never from the name. */
function a2RealFile(string $name, string $content): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'a2up');
    file_put_contents($path, $content);

    return new UploadedFile($path, $name, null, null, true);
}

function a2Pdf(string $name = 'evidence.pdf'): UploadedFile
{
    return a2RealFile($name, "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
}

function a2Png(string $name = 'chart.png'): UploadedFile
{
    return a2RealFile($name, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII='));
}

it('validates instructor submission configuration and applies edits to the next submission only', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    a2ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    // Defaults on a fresh assignment payload.
    $list = $this->getJson('/api/instructor/assignments')->assertOk();
    $row = collect($list->json('assignments'))->firstWhere('id', $t['assignment']->id);
    expect($row['submission_modes'])->toBe(['text', 'file', 'url'])
        ->and($row['allowed_file_types'])->toContain('pdf', 'zip', 'webp')
        ->and($row['max_file_size_mb'])->toBe(10)
        ->and($row['effective_max_file_size_mb'])->toBe(10)
        ->and($row['max_files'])->toBe(5);

    $created = $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'File Brief',
        'submission_modes' => ['file', 'url'], 'allowed_file_types' => ['PDF', 'png'],
        'max_file_size_mb' => 2, 'max_files' => 2,
    ])->assertCreated()
        ->assertJsonPath('assignment.submission_modes', ['file', 'url'])
        ->assertJsonPath('assignment.allowed_file_types', ['pdf', 'png'])
        ->assertJsonPath('assignment.max_file_size_mb', 2)
        ->assertJsonPath('assignment.max_files', 2);

    // Outside the system whitelist / unknown modes / empty lists refuse.
    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Bad', 'submission_modes' => ['video'],
    ])->assertUnprocessable()->assertJsonValidationErrors('submission_modes.0');
    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Bad', 'allowed_file_types' => ['exe'],
    ])->assertUnprocessable()->assertJsonValidationErrors('allowed_file_types.0');
    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Bad', 'submission_modes' => [],
    ])->assertUnprocessable()->assertJsonValidationErrors('submission_modes');
    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", ['max_files' => 0])
        ->assertUnprocessable()->assertJsonValidationErrors('max_files');

    // Learner submits text under the default config, then the
    // instructor narrows to file-only: the old submission stands and
    // only the next submission follows the new configuration.
    $this->actingAs($t['learner']);
    $this->postJson(a2SubmitUrl($t), ['content' => 'Written evidence long enough.'])->assertCreated();

    a2ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", [
        'submission_modes' => ['file'], 'allowed_file_types' => ['pdf'],
    ])->assertOk()->assertJsonPath('assignment.submission_modes', ['file']);

    $this->actingAs($t['learner']);
    $this->postJson(a2SubmitUrl($t), ['content' => 'Written evidence long enough.'])
        ->assertUnprocessable()->assertJsonValidationErrors('content');
    $this->post(a2SubmitUrl($t), ['files' => [a2Pdf()]], ['Accept' => 'application/json'])
        ->assertCreated()->assertJsonPath('submission.version', 2)
        ->assertJsonPath('submission.content', null);
    expect(Submission::where('assignment_id', $t['assignment']->id)->count())->toBe(2);
});

it('enforces submission modes, at-least-one component, and text minimum', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    $t['assignment']->update(['submission_modes' => ['url']]);

    $this->actingAs($t['learner']);
    $this->postJson(a2SubmitUrl($t), [])->assertUnprocessable()->assertJsonValidationErrors('content');
    $this->postJson(a2SubmitUrl($t), ['content' => 'Written evidence long enough.'])
        ->assertUnprocessable()->assertJsonValidationErrors('content');
    $this->post(a2SubmitUrl($t), ['files' => [a2Pdf()]], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('files');
    $this->postJson(a2SubmitUrl($t), ['links' => [['url' => 'https://example.com/prototype', 'title' => 'Prototype']]])
        ->assertCreated()
        ->assertJsonPath('submission.content', null)
        ->assertJsonPath('submission.links.0.url', 'https://example.com/prototype')
        ->assertJsonPath('submission.links.0.title', 'Prototype');

    $t['assignment']->update(['submission_modes' => ['text']]);
    $this->postJson(a2SubmitUrl($t), ['content' => 'short'])
        ->assertUnprocessable()->assertJsonValidationErrors('content');
    $this->postJson(a2SubmitUrl($t), ['links' => [['url' => 'https://example.com/x']]])
        ->assertUnprocessable()->assertJsonValidationErrors('links');
});

it('stores mixed file, link, and rich submissions privately and exposes them in payloads', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);

    $this->actingAs($t['learner']);
    $response = $this->post(a2SubmitUrl($t), [
        'content_format' => 'rich',
        'content_blocks' => json_encode([
            ['type' => 'heading', 'content' => 'Findings'],
            ['type' => 'paragraph', 'children' => [['text' => 'Interview evidence summary here.']]],
        ]),
        'links' => json_encode([['url' => 'https://example.com/demo', 'title' => 'Demo']]),
        'files' => [a2Pdf(), a2Png()],
    ], ['Accept' => 'application/json'])->assertCreated()
        ->assertJsonPath('submission.content_format', 'rich')
        ->assertJsonCount(2, 'submission.attachments')
        ->assertJsonPath('submission.links.0.title', 'Demo');

    $attachment = SubmissionAttachment::where('original_name', 'evidence.pdf')->firstOrFail();
    expect($attachment->scan_status)->toBe('not_scanned')
        ->and($attachment->sha256)->toHaveLength(64)
        ->and($attachment->path)->toStartWith("submissions/{$t['organization']->id}/")
        ->and($attachment->stored_name)->not->toBe('evidence.pdf');
    Storage::disk('local')->assertExists($attachment->path);
    // Storage internals never leak into the payload.
    expect($response->json('submission.attachments.0'))->not->toHaveKeys(['path', 'stored_name']);

    // Enrollment payload: submissions carry attachments+links, the
    // assignment carries its config, and drafts are listed.
    $mine = $this->getJson('/api/learning/my')->assertOk();
    $enrollment = $mine->json('enrollments.0');
    expect($enrollment['submissions'][0]['attachments'])->toHaveCount(2)
        ->and($enrollment['submissions'][0]['links'])->toHaveCount(1)
        ->and($enrollment)->toHaveKey('drafts');
    $row = collect($enrollment['cohort']['learning_path']['modules'])
        ->flatMap(fn ($m) => $m['assignments'])->firstWhere('id', $t['assignment']->id);
    expect($row['submission_modes'])->toBe(['text', 'file', 'url'])
        ->and($row['max_files'])->toBe(5)
        ->and($row['effective_max_file_size_mb'])->toBe(10);

    // Instructor queue carries attachments, links, and config.
    a2ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $queue = $this->getJson('/api/instructor/submissions')->assertOk();
    expect($queue->json('submissions.0.attachments'))->toHaveCount(2)
        ->and($queue->json('submissions.0.links.0.url'))->toBe('https://example.com/demo')
        ->and($queue->json('submissions.0.assignment.submission_modes'))->toBe(['text', 'file', 'url']);
});

it('rejects wrong type, MIME mismatch, oversize, and too many files', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    $t['assignment']->update(['allowed_file_types' => ['pdf', 'txt'], 'max_file_size_mb' => 1, 'max_files' => 2]);
    $this->actingAs($t['learner']);

    // Extension outside the assignment list.
    $this->post(a2SubmitUrl($t), ['files' => [a2Png()]], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('files.0');
    // Executable extension never passes.
    $this->post(a2SubmitUrl($t), ['files' => [a2RealFile('run.exe', 'MZ....')]], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('files.0');
    // Real MIME must match the extension family.
    $this->post(a2SubmitUrl($t), ['files' => [a2RealFile('fake.pdf', 'plain text, not a pdf')]], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('files.0');
    $this->post(a2SubmitUrl($t), ['files' => [a2RealFile('shell.txt', '<?php system(1);')]], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('files.0');
    // Size cap from the assignment configuration.
    $big = a2RealFile('big.pdf', "%PDF-1.4\n".str_repeat('a', 1024 * 1024));
    $this->post(a2SubmitUrl($t), ['files' => [$big]], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('files.0');
    // Count cap.
    $this->post(a2SubmitUrl($t), ['files' => [
        a2RealFile('a.txt', 'first evidence'), a2RealFile('b.txt', 'second evidence'), a2RealFile('c.txt', 'third evidence'),
    ]], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('files');

    expect(Submission::count())->toBe(0)->and(SubmissionAttachment::count())->toBe(0);
});

it('clamps the per-file cap to the 25 MB system maximum', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    $t['assignment']->update(['max_file_size_mb' => 100]);
    expect($t['assignment']->fresh()->effectiveMaxFileSizeMb())->toBe(25);

    $this->actingAs($t['learner']);
    $huge = UploadedFile::fake()->create('huge.pdf', 26 * 1024, 'application/pdf');
    $this->post(a2SubmitUrl($t), ['files' => [$huge]], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('files.0');
});

it('validates links: http/https public hosts only', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    $this->actingAs($t['learner']);

    foreach ([
        'javascript:alert(1)', 'ftp://example.com/file', 'https://localhost/admin',
        'http://127.0.0.1:8000/', 'http://192.168.1.10/router', 'http://10.0.0.5/',
        'http://[::1]/', 'https://intranet/page', 'https://user:pass@example.com/',
        'not-a-url',
    ] as $bad) {
        $this->postJson(a2SubmitUrl($t), ['links' => [['url' => $bad]]])
            ->assertUnprocessable()->assertJsonValidationErrors('links.0.url');
    }

    $this->postJson(a2SubmitUrl($t), ['links' => [
        ['url' => 'https://example.com/one'],
        ['url' => 'http://8.8.8.8/two', 'title' => 'Two'],
    ]])->assertCreated()
        ->assertJsonPath('submission.links.0.sort_order', 0)
        ->assertJsonPath('submission.links.1.sort_order', 1)
        ->assertJsonPath('submission.links.1.title', 'Two');
});

it('stores rich blocks, measures their text, and counts editor images as files', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    $t['assignment']->update(['max_files' => 1]);
    $this->actingAs($t['learner']);

    // Rich text under 10 characters refuses like plain text.
    $this->postJson(a2SubmitUrl($t), [
        'content_format' => 'rich',
        'content_blocks' => [['type' => 'paragraph', 'children' => [['text' => 'short']]]],
    ])->assertUnprocessable()->assertJsonValidationErrors('content');

    // Two editor images exceed max_files=1 even without uploads.
    $this->postJson(a2SubmitUrl($t), [
        'content_format' => 'rich',
        'content_blocks' => [
            ['type' => 'paragraph', 'children' => [['text' => 'Evidence with two images attached.']]],
            ['type' => 'image', 'attachment_id' => 9001],
            ['type' => 'image', 'attachment_id' => 9002],
        ],
    ])->assertUnprocessable()->assertJsonValidationErrors('files');

    $blocks = [
        ['type' => 'heading', 'content' => 'Plan'],
        ['type' => 'list', 'items' => ['Interview five founders', 'Ship the prototype']],
        ['type' => 'table', 'rows' => [[['text' => 'Metric'], ['text' => 'Value']]]],
    ];
    $this->postJson(a2SubmitUrl($t), ['content_format' => 'rich', 'content_blocks' => $blocks])
        ->assertCreated()
        ->assertJsonPath('submission.content_format', 'rich')
        ->assertJsonPath('submission.content_blocks', $blocks);
});

it('autosaves and restores drafts without counting attempts, then consumes the draft on submit', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    $t['assignment']->update(['max_attempts' => 1]);
    $this->actingAs($t['learner']);

    $this->getJson(a2DraftUrl($t))->assertOk()->assertJsonPath('draft', null);

    $saved = $this->putJson(a2DraftUrl($t), [
        'content' => 'Draft evidence in progress',
        'content_format' => 'plain',
        'links' => [['url' => 'https://example.com/draft']],
    ])->assertOk()->assertJsonPath('draft.version', 1)
        ->assertJsonPath('draft.content', 'Draft evidence in progress');

    $this->putJson(a2DraftUrl($t), ['content' => 'Draft evidence, second save', 'version' => 1])
        ->assertOk()->assertJsonPath('draft.version', 2);
    // Stale tab (version 1) is refused with the current draft.
    $this->putJson(a2DraftUrl($t), ['content' => 'Stale overwrite attempt', 'version' => 1])
        ->assertStatus(409)->assertJsonPath('draft.version', 2)
        ->assertJsonPath('draft.content', 'Draft evidence, second save');

    $this->getJson(a2DraftUrl($t))->assertOk()
        ->assertJsonPath('draft.links.0.url', 'https://example.com/draft');

    // Draft never counts as an attempt and stays out of the queue.
    expect(Submission::count())->toBe(0);
    $mine = $this->getJson('/api/learning/my')->assertOk();
    $row = collect($mine->json('enrollments.0.cohort.learning_path.modules'))
        ->flatMap(fn ($m) => $m['assignments'])->firstWhere('id', $t['assignment']->id);
    expect($row['attempts_used'])->toBe(0)->and($row['attempts_left'])->toBe(1)
        ->and($mine->json('enrollments.0.drafts'))->toHaveCount(1);
    a2ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->getJson('/api/instructor/submissions')->assertOk()->assertJsonCount(0, 'submissions');

    // Another learner cannot read or write this draft.
    $this->actingAs($t['learner2']);
    $this->getJson(a2DraftUrl($t))->assertForbidden();
    $this->putJson(a2DraftUrl($t), ['content' => 'Hijack draft content'])->assertForbidden();

    // Submitting consumes the draft.
    $this->actingAs($t['learner']);
    $this->postJson(a2SubmitUrl($t), [
        'content' => 'Draft evidence, second save',
        'links' => [['url' => 'https://example.com/draft']],
    ])->assertCreated();
    $this->getJson(a2DraftUrl($t))->assertOk()->assertJsonPath('draft', null);
    expect(SubmissionDraft::count())->toBe(0);
});

it('uploads draft attachments, deletes them, and attaches them on submit', function () {
    $t = makeA2Tenant();
    a2CompleteLesson($t);
    $this->actingAs($t['learner']);

    $uploaded = $this->post(a2DraftUrl($t).'/attachments', ['file' => a2Pdf()], ['Accept' => 'application/json'])
        ->assertCreated()->assertJsonPath('attachment.original_name', 'evidence.pdf');
    $attachmentId = $uploaded->json('attachment.id');
    $path = SubmissionAttachment::findOrFail($attachmentId)->path;
    Storage::disk('local')->assertExists($path);
    expect(Submission::count())->toBe(0);

    // Invalid draft files follow the same validation as submissions.
    $this->post(a2DraftUrl($t).'/attachments', ['file' => a2RealFile('fake.pdf', 'not a pdf')], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('file');

    $second = $this->post(a2DraftUrl($t).'/attachments', ['file' => a2Png()], ['Accept' => 'application/json'])
        ->assertCreated();
    $secondId = $second->json('attachment.id');
    $secondPath = SubmissionAttachment::findOrFail($secondId)->path;

    // Deleting one draft attachment removes its stored file.
    $this->deleteJson(a2DraftUrl($t)."/attachments/{$secondId}")->assertOk()->assertJsonPath('deleted', true);
    Storage::disk('local')->assertMissing($secondPath);
    $this->deleteJson(a2DraftUrl($t)."/attachments/{$secondId}")->assertNotFound();

    // Submit attaches the listed draft file and deletes the draft.
    $this->postJson(a2SubmitUrl($t), [
        'content' => 'Evidence with attached report.',
        'draft_attachment_ids' => [$attachmentId],
    ])->assertCreated()->assertJsonCount(1, 'submission.attachments')
        ->assertJsonPath('submission.attachments.0.id', $attachmentId);
    $attached = SubmissionAttachment::findOrFail($attachmentId);
    expect($attached->submission_id)->not->toBeNull()
        ->and($attached->draft_id)->toBeNull()
        ->and(SubmissionDraft::count())->toBe(0);
    Storage::disk('local')->assertExists($path);

    // Deleting a whole draft removes its files too.
    $again = $this->post(a2DraftUrl($t).'/attachments', ['file' => a2Pdf('again.pdf')], ['Accept' => 'application/json'])
        ->assertCreated();
    $againPath = SubmissionAttachment::findOrFail($again->json('attachment.id'))->path;
    $this->deleteJson(a2DraftUrl($t))->assertOk()->assertJsonPath('deleted', true);
    Storage::disk('local')->assertMissing($againPath);
    $this->getJson(a2DraftUrl($t))->assertOk()->assertJsonPath('draft', null);
});

it('authorizes attachment download for owner, cohort instructor, and org admin only', function () {
    $t = makeA2Tenant();
    $other = makeA2Tenant('-other');
    a2CompleteLesson($t);

    $this->actingAs($t['learner']);
    $this->post(a2SubmitUrl($t), ['files' => [a2Pdf('My Report (final).pdf')]], ['Accept' => 'application/json'])
        ->assertCreated();
    $attachment = SubmissionAttachment::firstOrFail();
    $url = "/api/submission-attachments/{$attachment->id}/download";

    // Owner downloads with a sanitized filename.
    $download = $this->get($url)->assertOk();
    expect($download->headers->get('Content-Disposition'))->toContain('My Report _final_.pdf');

    // Another learner gets 404, not 403.
    $this->actingAs($t['learner2']);
    $this->get($url)->assertNotFound();

    // Cohort instructor in the organization context may download; audit is written.
    a2ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->get($url)->assertOk();
    expect(AuditLog::where('action', 'submission_attachment.downloaded')
        ->where('subject_id', $attachment->id)->count())->toBeGreaterThanOrEqual(2);

    // The same instructor outside the organization context may not.
    $this->postJson('/api/auth/context', ['type' => 'personal'])->assertOk();
    $this->get($url)->assertNotFound();

    // Organization admin (view-only) in context may download.
    a2ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');
    $this->get($url)->assertOk();

    // Cross-organization instructor in their own context gets 404.
    a2ActAs($this, $other['instructor'], $other['organization'], 'instructor');
    $this->get($url)->assertNotFound();
    a2ActAs($this, $other['orgAdmin'], $other['organization'], 'organization_admin');
    $this->get($url)->assertNotFound();
});
