<?php

namespace App\Services;

use App\Models\Assignment;
use App\Models\SubmissionAttachment;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * A2 submission components: rich-text blocks, links, and private file
 * attachments. Shared by official submission, draft autosave/upload,
 * and authorized download so every path enforces the same rules:
 * assignment modes/types are instructor-narrowed inside the system
 * whitelist, the per-file cap is clamped to 25 MB, real MIME (read
 * from file contents) must match the extension family, links are
 * http/https only with localhost/private/reserved hosts refused, and
 * files live on the private local disk under random names. There is
 * no malware scanner yet: attachments record sha256 and
 * scan_status=not_scanned, and nothing claims otherwise.
 */
class SubmissionContent
{
    /** Real-MIME families accepted per extension (OOXML is a zip container). */
    private const MIME_FAMILIES = [
        'pdf' => ['application/pdf'],
        'doc' => ['application/msword', 'application/x-ole-storage'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
        'xls' => ['application/vnd.ms-excel', 'application/x-ole-storage', 'application/msword'],
        'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
        'ppt' => ['application/vnd.ms-powerpoint', 'application/x-ole-storage'],
        'pptx' => ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'],
        'txt' => ['text/plain'],
        'md' => ['text/plain', 'text/markdown', 'text/x-markdown'],
        'csv' => ['text/plain', 'text/csv', 'application/csv'],
        'png' => ['image/png'],
        'jpg' => ['image/jpeg'],
        'jpeg' => ['image/jpeg'],
        'webp' => ['image/webp'],
        'zip' => ['application/zip', 'application/x-zip-compressed'],
    ];

    /** Block keys that never carry learner text (structure/metadata). */
    private const NON_TEXT_KEYS = [
        'type', 'id', 'key', 'url', 'href', 'src', 'attachment_id', 'attachmentId',
        'file_id', 'fileId', 'align', 'alignment', 'level', 'format', 'language',
        'mime', 'extension', 'scan_status', 'created_at', 'updated_at',
    ];

    /**
     * Accept an array, a JSON string (multipart forms cannot nest), or
     * null; anything else is a field error, never a silent drop.
     */
    public function normalizeArrayInput(mixed $value, string $field): ?array
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            if (! is_array($decoded)) {
                throw ValidationException::withMessages([
                    $field => ["The {$field} field must be a valid list."],
                ]);
            }

            return $decoded;
        }
        if (is_array($value)) {
            return $value;
        }

        throw ValidationException::withMessages([
            $field => ["The {$field} field must be a valid list."],
        ]);
    }

    /**
     * Validate and normalize submission links. Only http/https, no
     * embedded credentials, no localhost / single-label / *.local /
     * *.internal hosts, and no private or reserved IP literals. The
     * server never fetches these URLs in A2, so no DNS resolution is
     * performed (a public name resolving privately is not fetched).
     *
     * @return list<array{url: string, title: ?string, sort_order: int}>
     */
    public function validateLinks(array $links, string $field = 'links'): array
    {
        $normalized = [];
        foreach (array_values($links) as $index => $link) {
            $errorKey = "{$field}.{$index}.url";
            if (! is_array($link) || ! isset($link['url']) || ! is_string($link['url'])) {
                throw ValidationException::withMessages([
                    $errorKey => ['Enter a link URL starting with http:// or https://.'],
                ]);
            }
            $url = trim($link['url']);
            $title = isset($link['title']) && is_string($link['title']) ? trim($link['title']) : null;
            if ($title !== null && mb_strlen($title) > 255) {
                throw ValidationException::withMessages([
                    "{$field}.{$index}.title" => ['The link title must be at most 255 characters.'],
                ]);
            }
            if (mb_strlen($url) > 2048) {
                throw ValidationException::withMessages([
                    $errorKey => ['The link URL is too long.'],
                ]);
            }

            $parts = parse_url($url);
            $scheme = strtolower((string) ($parts['scheme'] ?? ''));
            $host = strtolower(trim((string) ($parts['host'] ?? ''), "[] \t\n\r\0\x0B."));
            if (! in_array($scheme, ['http', 'https'], true) || $host === ''
                || isset($parts['user']) || isset($parts['pass'])
                || $this->isBlockedHost($host)) {
                throw ValidationException::withMessages([
                    $errorKey => ['Enter a public link URL starting with http:// or https://. Local and private network addresses are not accepted.'],
                ]);
            }

            $normalized[] = [
                'url' => $url,
                'title' => $title !== '' ? $title : null,
                'sort_order' => isset($link['sort_order']) && is_numeric($link['sort_order'])
                    ? (int) $link['sort_order'] : $index,
            ];
        }

        return $normalized;
    }

    private function isBlockedHost(string $host): bool
    {
        if ($host === 'localhost' || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
            return true;
        }
        // IP literal: only globally routable addresses pass.
        if (filter_var($host, FILTER_VALIDATE_IP)) {
            return filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
        }

        // Single-label hosts (intranet names) and malformed labels.
        return ! str_contains($host, '.')
            || preg_match('/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/', $host) !== 1;
    }

    /** Plain text carried by a rich block tree (structure keys excluded). */
    public function blocksText(?array $blocks): string
    {
        if (! $blocks) {
            return '';
        }
        $parts = [];
        $walk = function (mixed $node, ?string $key) use (&$walk, &$parts): void {
            if (is_string($node)) {
                if ($key === null || ! in_array($key, self::NON_TEXT_KEYS, true)) {
                    $parts[] = $node;
                }

                return;
            }
            if (is_array($node)) {
                foreach ($node as $childKey => $child) {
                    $walk($child, is_string($childKey) ? $childKey : $key);
                }
            }
        };
        $walk($blocks, null);

        return trim(implode(' ', array_filter(array_map('trim', $parts))));
    }

    /**
     * Editor images inside blocks count toward the file cap. An image
     * block that references an attachment already counted (draft
     * attachment ids passed in) is the same file, not a second one.
     */
    public function editorImageCount(?array $blocks, array $countedAttachmentIds = []): int
    {
        if (! $blocks) {
            return 0;
        }
        $counted = array_map('intval', $countedAttachmentIds);
        $images = 0;
        $walk = function (mixed $node) use (&$walk, &$images, $counted): void {
            if (! is_array($node)) {
                return;
            }
            $type = strtolower((string) ($node['type'] ?? ''));
            if (in_array($type, ['image', 'img', 'picture'], true)) {
                $attachmentId = $node['attachment_id'] ?? $node['attachmentId']
                    ?? $node['file_id'] ?? $node['fileId'] ?? null;
                if ($attachmentId === null || ! in_array((int) $attachmentId, $counted, true)) {
                    $images++;
                }
            }
            foreach ($node as $child) {
                $walk($child);
            }
        };
        $walk($blocks);

        return $images;
    }

    /**
     * Validate one uploaded file against the assignment configuration:
     * extension in the allowed list, size within the clamped cap, and
     * real MIME matching the extension family (a renamed script or
     * document fails here even with a friendly extension).
     *
     * @return array{extension: string, mime: string, size: int}
     */
    public function validateUpload(UploadedFile $file, Assignment $assignment, string $field): array
    {
        if (! $file->isValid()) {
            throw ValidationException::withMessages([
                $field => ['The file could not be uploaded. Choose the file again.'],
            ]);
        }

        $extension = strtolower($file->getClientOriginalExtension());
        if (! in_array($extension, $assignment->allowedFileTypeList(), true)) {
            throw ValidationException::withMessages([
                $field => ['This file type is not accepted for this assignment. Accepted types: '
                    .implode(', ', $assignment->allowedFileTypeList()).'.'],
            ]);
        }

        $size = (int) $file->getSize();
        $capBytes = $assignment->effectiveMaxFileSizeMb() * 1024 * 1024;
        if ($size <= 0) {
            throw ValidationException::withMessages([
                $field => ['The file is empty. Choose a file with content.'],
            ]);
        }
        if ($size > $capBytes) {
            throw ValidationException::withMessages([
                $field => ["Each file must be at most {$assignment->effectiveMaxFileSizeMb()} MB for this assignment."],
            ]);
        }

        $mime = strtolower((string) $file->getMimeType());
        if (! in_array($mime, self::MIME_FAMILIES[$extension] ?? [], true)) {
            throw ValidationException::withMessages([
                $field => ['The file content does not match its file type. Export or save it again in the stated format.'],
            ]);
        }

        return ['extension' => $extension, 'mime' => $mime, 'size' => $size];
    }

    /**
     * Re-validate an already-stored draft attachment against the
     * assignment configuration that applies to the next submission
     * (configuration edits after drafting apply at submit time).
     */
    public function validateStoredAttachment(SubmissionAttachment $attachment, Assignment $assignment, string $field): void
    {
        $capBytes = $assignment->effectiveMaxFileSizeMb() * 1024 * 1024;
        if (! in_array(strtolower($attachment->extension), $assignment->allowedFileTypeList(), true)
            || $attachment->size > $capBytes
            || ! in_array(strtolower($attachment->mime), self::MIME_FAMILIES[strtolower($attachment->extension)] ?? [], true)) {
            throw ValidationException::withMessages([
                $field => ['An attached draft file no longer matches this assignment\'s file rules. Remove it and attach a file that fits the current types and size limit.'],
            ]);
        }
    }

    /** Store an already-validated upload on the private disk and record it. */
    public function storeUpload(
        UploadedFile $file,
        array $meta,
        int $organizationId,
        int $userId,
        ?int $submissionId = null,
        ?int $draftId = null,
    ): SubmissionAttachment {
        $storedName = Str::uuid()->toString().'.'.$meta['extension'];
        $directory = "submissions/{$organizationId}";
        $path = "{$directory}/{$storedName}";
        Storage::disk('local')->putFileAs($directory, $file, $storedName);

        return SubmissionAttachment::create([
            'submission_id' => $submissionId,
            'draft_id' => $draftId,
            'organization_id' => $organizationId,
            'user_id' => $userId,
            'original_name' => $file->getClientOriginalName(),
            'stored_name' => $storedName,
            'path' => $path,
            'mime' => $meta['mime'],
            'extension' => $meta['extension'],
            'size' => $meta['size'],
            'sha256' => hash_file('sha256', $file->getRealPath()),
            'scan_status' => 'not_scanned',
        ]);
    }

    public function deleteStoredFile(SubmissionAttachment $attachment): void
    {
        if ($attachment->path) {
            Storage::disk('local')->delete($attachment->path);
        }
    }

    /** Download filename: original name stripped of path/header hazards. */
    public function sanitizedDownloadName(SubmissionAttachment $attachment): string
    {
        $name = basename(str_replace('\\', '/', (string) $attachment->original_name));
        $name = preg_replace('/[^\p{L}\p{N}._\- ]+/u', '_', $name) ?? '';
        $name = trim($name, " ._\t\n\r\0\x0B");
        $extension = strtolower($attachment->extension);
        if ($name === '') {
            $name = 'attachment';
        }
        if (! str_ends_with(strtolower($name), '.'.$extension)) {
            $name .= '.'.$extension;
        }
        if (mb_strlen($name) > 180) {
            $name = mb_substr($name, 0, 180 - strlen($extension) - 1).'.'.$extension;
        }

        return $name;
    }
}
