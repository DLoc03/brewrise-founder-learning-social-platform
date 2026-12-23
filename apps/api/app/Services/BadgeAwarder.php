<?php

namespace App\Services;

use App\Models\BadgeAward;
use App\Models\BadgeDefinition;
use App\Models\EvidenceItem;
use App\Models\Project;
use App\Models\ProjectFeedback;
use App\Models\User;
use Carbon\CarbonInterface;

/**
 * Awards badges from evidence that already exists in the system.
 *
 * A badge never upgrades trust on its own: the award carries the trust label
 * of the evidence (or system state) that earned it, so provenance stays
 * readable on the profile. Every award is idempotent — re-running the
 * backfill (e.g. re-seeding) never duplicates a badge.
 */
class BadgeAwarder
{
    /** code => [title, description] */
    public const DEFINITIONS = [
        'path_completed' => [
            'Path Completed',
            'Completed a foundation learning path; recorded by the system when the path finished.',
        ],
        'founder_ready' => [
            'Founder Ready',
            'A project this founder belongs to passed the founder-ready gate on confirmed evidence.',
        ],
        'funded' => [
            'Funded',
            'A project this founder belongs to reached the funded stage through a two-sided confirmed commitment.',
        ],
        'mentor_feedback' => [
            'Mentor Feedback',
            'A verified mentor confirmed evidence or marked a project pitch-ready.',
        ],
    ];

    /** Ensure the four badge definitions exist. @return array<string, BadgeDefinition> */
    public function definitions(): array
    {
        $definitions = [];
        foreach (self::DEFINITIONS as $code => [$title, $description]) {
            $definitions[$code] = BadgeDefinition::updateOrCreate(
                ['code' => $code],
                ['title' => $title, 'description' => $description]
            );
        }

        return $definitions;
    }

    /**
     * Award one badge idempotently. The unique index covers awards linked to
     * evidence; firstOrCreate also covers the null-evidence case, which the
     * index cannot deduplicate.
     */
    public function award(User $user, string $code, ?EvidenceItem $evidence, string $trustLabel, ?CarbonInterface $awardedAt = null): BadgeAward
    {
        $definition = $this->definitions()[$code]
            ?? throw new \InvalidArgumentException("Unknown badge code: {$code}");

        return BadgeAward::firstOrCreate(
            [
                'user_id' => $user->id,
                'badge_definition_id' => $definition->id,
                'evidence_item_id' => $evidence?->id,
            ],
            [
                'trust_label' => $trustLabel,
                'awarded_at' => $awardedAt ?? now(),
            ]
        );
    }

    /**
     * Backfill awards from existing evidence and project stages.
     * Safe to re-run. Returns the number of awards ensured.
     */
    public function backfill(): int
    {
        $this->definitions();
        $ensured = 0;

        // Path completion: only system-recorded completion evidence counts,
        // never a self-declared claim of having finished a path.
        EvidenceItem::where('kind', 'learning_path_completed')
            ->where('trust_label', 'system_recorded')
            ->where('status', 'recorded')
            ->with('user')
            ->each(function (EvidenceItem $evidence) use (&$ensured) {
                if (! $evidence->user) {
                    return;
                }
                $this->award($evidence->user, 'path_completed', $evidence, 'system_recorded',
                    $evidence->occurred_at ?? $evidence->created_at);
                $ensured++;
            });

        // Founder-ready / funded: the gate result is system state, so the
        // award is system_recorded; link the member's own confirmed evidence
        // on that project when there is one, for provenance. A funded project
        // also passed the gate, so its members earn both badges.
        Project::whereIn('stage', ['founder_ready', 'funded'])
            ->with(['members' => fn ($q) => $q->where('status', 'active')->with('user')])
            ->each(function (Project $project) use (&$ensured) {
                foreach ($project->members as $member) {
                    if (! $member->user) {
                        continue;
                    }
                    $evidence = $project->evidence()
                        ->where('user_id', $member->user_id)
                        ->where('trust_label', 'confirmed_by_related_party')
                        ->whereNotNull('confirmed_by_user_id')
                        ->where('status', 'recorded')
                        ->orderBy('occurred_at')
                        ->first();
                    $this->award($member->user, 'founder_ready', $evidence, 'system_recorded',
                        $evidence?->occurred_at ?? $project->updated_at);
                    $ensured++;
                    if ($project->stage === 'funded') {
                        $this->award($member->user, 'funded', $evidence, 'system_recorded',
                            $project->updated_at);
                        $ensured++;
                    }
                }
            });

        // Mentor feedback: a verified mentor either confirmed someone's
        // evidence or marked a project pitch-ready. Confirmation by other
        // roles (e.g. an instructor) does not earn this badge.
        EvidenceItem::where('trust_label', 'confirmed_by_related_party')
            ->whereNotNull('confirmed_by_user_id')
            ->where('status', 'recorded')
            ->with('confirmedBy')
            ->each(function (EvidenceItem $evidence) use (&$ensured) {
                $mentor = $evidence->confirmedBy;
                if (! $mentor || ! $this->isVerifiedMentor($mentor)) {
                    return;
                }
                $this->award($mentor, 'mentor_feedback', $evidence, 'confirmed_by_related_party',
                    $evidence->occurred_at ?? $evidence->created_at);
                $ensured++;
            });

        ProjectFeedback::where('kind', 'pitch_ready')
            ->where('author_role', 'mentor')
            ->with('author')
            ->each(function (ProjectFeedback $feedback) use (&$ensured) {
                $mentor = $feedback->author;
                if (! $mentor || ! $this->isVerifiedMentor($mentor)) {
                    return;
                }
                $this->award($mentor, 'mentor_feedback', null, 'confirmed_by_related_party',
                    $feedback->created_at);
                $ensured++;
            });

        return $ensured;
    }

    private function isVerifiedMentor(User $user): bool
    {
        return $user->roleProfiles()
            ->where('role', 'mentor')
            ->where('status', 'active')
            ->where('verification_status', 'verified')
            ->exists();
    }
}
