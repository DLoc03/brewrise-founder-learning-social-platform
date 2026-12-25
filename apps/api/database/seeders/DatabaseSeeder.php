<?php

namespace Database\Seeders;

use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\LearningPath;
use App\Models\EvidenceItem;
use App\Models\InvestmentCommitment;
use App\Models\InvestorConnection;
use App\Models\Organization;
use App\Models\PlatformRule;
use App\Models\Project;
use App\Services\BadgeAwarder;
use App\Services\FounderReadyGate;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $anchor = Organization::updateOrCreate(['slug' => 'anchor-learning-center'], [
            'name' => 'Anchor Learning Center', 'status' => 'approved',
            'description' => 'Anchor organization for the first cohort.',
        ]);
        $second = Organization::updateOrCreate(['slug' => 'second-learning-center'], [
            'name' => 'Second Learning Center', 'status' => 'approved',
            'description' => 'Second organization used to prove tenant isolation.',
        ]);

        $platform = $this->user('Platform Admin', 'platform@brewrise.test');
        $platform->platformAdmin()->updateOrCreate([], ['status' => 'active']);

        $orgAdmin = $this->user('Organization Admin', 'org-admin@brewrise.test');
        $this->membership($orgAdmin, $anchor, 'organization_admin');

        $instructor = $this->user('Instructor', 'instructor@brewrise.test');
        $instructor->roleProfiles()->updateOrCreate(['role' => 'instructor'], ['status' => 'active', 'verification_status' => 'confirmed']);
        $this->membership($instructor, $anchor, 'instructor');
        $this->membership($instructor, $second, 'instructor');

        $learner = $this->user('Learner', 'learner@brewrise.test');
        $learner->roleProfiles()->updateOrCreate(['role' => 'learner'], ['status' => 'active', 'current_gate' => 'starting']);
        $learner->roleProfiles()->firstOrCreate(['role' => 'mentor'], ['status' => 'active', 'verification_status' => 'pending']);
        $this->membership($learner, $anchor, 'learner');

        $mentor = $this->user('Mentor', 'mentor@brewrise.test');
        $mentor->roleProfiles()->updateOrCreate(['role' => 'mentor'], ['status' => 'active', 'verification_status' => 'verified']);

        $investor = $this->user('Investor', 'investor@brewrise.test');
        $investor->roleProfiles()->updateOrCreate(['role' => 'investor'], ['status' => 'active', 'verification_status' => 'verified', 'current_gate' => 'verified']);

        $secondAdmin = $this->user('Second Organization Admin', 'org2-admin@brewrise.test');
        $this->membership($secondAdmin, $second, 'organization_admin');

        $secondLearner = $this->user('Second Learner', 'learner2@brewrise.test');
        $secondLearner->roleProfiles()->updateOrCreate(['role' => 'learner'], ['status' => 'active', 'current_gate' => 'starting']);
        $this->membership($secondLearner, $second, 'learner');

        $this->seedLearning($anchor, $instructor, $learner, true);
        $this->seedLearning($second, $instructor, $secondLearner, false);
        $this->seedProjects($anchor, $second, $instructor, $learner, $mentor, $secondLearner);
        $this->seedInvestments($anchor, $instructor, $mentor, $investor);
        $this->seedProfilesAndBadges($learner, $mentor, $investor);
        $this->seedAdministration();
    }

    /**
     * BR-009 sample administration queue: one pending mentor request (the
     * learner sample), one pending investor, one pending organization with
     * its applicant admin, and the standing platform rules. firstOrCreate
     * throughout so re-seeding never reverts a decision already made.
     */
    private function seedAdministration(): void
    {
        $mentorApplicant = $this->user('Mentor Applicant', 'mentor-applicant@brewrise.test');
        $mentorApplicant->roleProfiles()->firstOrCreate(
            ['role' => 'mentor'],
            ['status' => 'active', 'verification_status' => 'pending']
        );

        $investorApplicant = $this->user('Investor Applicant', 'investor-applicant@brewrise.test');
        $investorApplicant->roleProfiles()->firstOrCreate(
            ['role' => 'investor'],
            ['status' => 'active', 'verification_status' => 'pending']
        );

        $pendingOrganization = Organization::firstOrCreate(
            ['slug' => 'harbor-founder-center'],
            ['name' => 'Harbor Founder Center', 'status' => 'pending',
             'description' => 'Training organization awaiting platform approval.']
        );
        $applicantAdmin = $this->user('Harbor Center Admin', 'harbor-admin@brewrise.test');
        $applicantAdmin->organizationMemberships()->firstOrCreate(
            ['organization_id' => $pendingOrganization->id, 'membership_role' => 'organization_admin'],
            ['status' => 'pending']
        );

        $rules = [
            ['reputation-cannot-be-bought', 'Reputation cannot be bought',
             'Badges, certificates, and reputation come from recorded evidence with a provenance label. Payment buys learning access, presence, and tools, never trust.'],
            ['evidence-provenance', 'Evidence carries provenance',
             'Every achievement names where its evidence came from: self-declared, document checked, confirmed by a related party, or recorded by Brewrise.'],
            ['brewbase-optional', 'Brewbase stays optional',
             'Brewbase is introduced where it helps founders operate; it is never required to learn, pitch, or receive investment on Brewrise.'],
        ];
        foreach ($rules as [$slug, $title, $body]) {
            PlatformRule::firstOrCreate(['slug' => $slug], ['title' => $title, 'body' => $body, 'status' => 'active']);
        }
    }

    private function seedLearning(Organization $organization, User $instructor, User $learner, bool $isAnchor): void
    {
        $path = LearningPath::updateOrCreate(
            ['organization_id' => $organization->id, 'slug' => $isAnchor ? 'founder-foundations' : 'founder-basics'],
            [
                'title' => $isAnchor ? 'Founder Foundations' : 'Founder Basics',
                'summary' => 'A structured path from problem discovery to a pitch-ready project.',
                'goal' => 'Build evidence for a founder-ready project.',
                'attainable_gate' => 'founder_ready',
                'status' => 'published',
                'visibility' => 'public',
            ]
        );

        $modules = [
            ['Problem Discovery', 'Find a problem worth solving.', ['Talk to potential customers', 'Map the current workaround'], 'Problem evidence brief'],
            ['Solution Design', 'Shape the smallest useful solution.', ['Define the core promise', 'Sketch the first workflow'], 'Solution outline'],
            ['Validation', 'Test the solution with real users.', ['Run a concierge test', 'Measure willingness to pay'], 'Validation report'],
            ['Pitch Readiness', 'Turn evidence into a clear pitch.', ['Build the evidence story', 'Prepare the funding ask'], 'Pitch deck draft'],
        ];

        $firstAssignment = null;
        foreach ($modules as $index => [$title, $summary, $lessons, $assignmentTitle]) {
            $module = $path->modules()->updateOrCreate(
                ['sort_order' => $index + 1],
                ['organization_id' => $organization->id, 'title' => $title, 'summary' => $summary]
            );
            foreach ($lessons as $lessonIndex => $lessonTitle) {
                $module->lessons()->updateOrCreate(
                    ['sort_order' => $lessonIndex + 1],
                    [
                        'organization_id' => $organization->id,
                        'title' => $lessonTitle,
                        'content' => $lessonTitle.'. Work through the material, note the evidence gathered, and prepare the module assignment.',
                        'status' => 'published',
                    ]
                );
            }
            $assignment = $module->assignments()->updateOrCreate(
                ['sort_order' => 1],
                [
                    'organization_id' => $organization->id,
                    'title' => $assignmentTitle,
                    'instructions' => 'Submit a concise document with evidence, findings, and next steps.',
                    'required' => true,
                    'status' => 'published',
                    'late_policy' => 'allow_late',
                    'published_at' => now(),
                ]
            );
            $firstAssignment ??= $assignment;
            // One draft example (anchor, first module) so the instructor
            // assignment manager has a draft to publish; learners never
            // see it until it is published.
            if ($isAnchor && $index === 0) {
                $module->assignments()->updateOrCreate(
                    ['sort_order' => 2],
                    [
                        'organization_id' => $organization->id,
                        'title' => 'Customer interview notes (draft)',
                        'instructions' => 'Draft assignment: attach raw interview notes before summarizing.',
                        'required' => false,
                        'status' => 'draft',
                        'late_policy' => 'allow_late',
                    ]
                );
            }
        }

        $cohort = Cohort::updateOrCreate(
            ['organization_id' => $organization->id, 'slug' => $isAnchor ? 'founder-cohort-01' : 'founder-cohort-02'],
            [
                'learning_path_id' => $path->id,
                'name' => $isAnchor ? 'Founder Cohort 01' : 'Founder Cohort 02',
                'status' => 'open',
                'starts_at' => now()->subDays(7),
                'ends_at' => now()->addDays(49),
                'capacity' => 12,
            ]
        );
        $cohort->instructors()->updateOrCreate(['user_id' => $instructor->id], ['organization_id' => $organization->id]);

        $enrollment = Enrollment::updateOrCreate(
            ['cohort_id' => $cohort->id, 'user_id' => $learner->id],
            ['organization_id' => $organization->id, 'status' => 'active', 'enrolled_at' => now()->subDays(6)]
        );

        $firstLesson = $path->modules()->first()->lessons()->first();
        $enrollment->lessonProgress()->updateOrCreate(
            ['lesson_id' => $firstLesson->id],
            ['organization_id' => $organization->id, 'user_id' => $learner->id, 'status' => 'completed', 'completed_at' => now()->subDays(5)]
        );
        $enrollment->submissions()->updateOrCreate(
            ['assignment_id' => $firstAssignment->id, 'version' => 1],
            [
                'organization_id' => $organization->id,
                'user_id' => $learner->id,
                'content' => 'Problem evidence brief based on five customer conversations, with quotes and the current workaround mapped.',
                'status' => 'submitted',
                'submitted_at' => now()->subDays(4),
            ]
        );
    }

    private function seedProjects(Organization $anchor, Organization $second, User $instructor, User $learner, User $mentor, User $secondLearner): void
    {
        $gate = app(FounderReadyGate::class);
        $gate->definition();

        $building = Project::updateOrCreate(['slug' => 'cafe-queue'], [
            'organization_id' => $anchor->id, 'name' => 'Cafe Queue',
            'summary' => 'Pre-order pickup for small coffee shops.',
            'problem' => 'Morning queues lose repeat customers at small coffee shops.',
            'target_customer' => 'Independent coffee shops with a morning rush.',
            'solution' => 'QR pre-order with a pickup time slot.',
            'business_model' => 'Monthly subscription per shop.',
            'funding_ask' => null, 'visibility' => 'private',
        ]);
        $building->members()->updateOrCreate(['user_id' => $learner->id], ['role' => 'founder', 'status' => 'active']);
        $building->mentors()->updateOrCreate(['mentor_user_id' => $mentor->id],
            ['status' => 'active', 'scope' => 'Problem evidence and pitch readiness.']);
        $building->evidence()->updateOrCreate(
            ['user_id' => $learner->id, 'kind' => 'problem_evidence', 'title' => 'Five customer conversations'],
            ['organization_id' => $anchor->id, 'subject_type' => 'project', 'subject_id' => $building->id,
             'description' => 'Quotes and workaround notes from five coffee shop customers.',
             'trust_label' => 'self_declared', 'status' => 'recorded', 'occurred_at' => now()->subDays(3)]
        );
        $building->feedback()->firstOrCreate(
            ['author_user_id' => $mentor->id, 'kind' => 'comment'],
            ['author_role' => 'mentor', 'body' => 'Strong problem signal. Confirm the evidence and complete the funding ask before pitching.', 'status' => 'open']
        );
        $gate->evaluate($building->fresh());

        $readyFounder = $this->user('Ready Founder', 'founder-ready@brewrise.test');
        $readyFounder->roleProfiles()->updateOrCreate(['role' => 'learner'], ['status' => 'active', 'current_gate' => 'founder_ready']);
        $this->membership($readyFounder, $anchor, 'learner');
        EvidenceItem::updateOrCreate(
            ['user_id' => $readyFounder->id, 'kind' => 'learning_path_completed', 'subject_type' => 'learning_path', 'subject_id' => 1],
            ['organization_id' => $anchor->id, 'title' => 'Learning path completed: Founder Foundations',
             'trust_label' => 'system_recorded', 'status' => 'recorded', 'occurred_at' => now()->subDays(10)]
        );
        $ready = Project::updateOrCreate(['slug' => 'studio-ledger'], [
            'organization_id' => $anchor->id, 'name' => 'Studio Ledger',
            'summary' => 'Simple billing and delivery tracking for small studios.',
            'problem' => 'Small studios lose track of billable work across chat threads.',
            'target_customer' => 'Design and content studios with two to ten people.',
            'solution' => 'One ledger for work, approvals, and invoices.',
            'business_model' => 'Monthly subscription per studio.',
            'funding_ask' => 'USD 25,000 pre-seed for product build and pilot onboarding.',
            'visibility' => 'public',
        ]);
        $ready->members()->updateOrCreate(['user_id' => $readyFounder->id], ['role' => 'founder', 'status' => 'active']);
        $ready->mentors()->updateOrCreate(['mentor_user_id' => $mentor->id],
            ['status' => 'active', 'scope' => 'Pitch readiness review.']);
        $ready->evidence()->updateOrCreate(
            ['user_id' => $readyFounder->id, 'kind' => 'problem_evidence', 'title' => 'Eight studio interviews'],
            ['organization_id' => $anchor->id, 'subject_type' => 'project', 'subject_id' => $ready->id,
             'description' => 'Interview notes confirmed during cohort review.',
             'trust_label' => 'confirmed_by_related_party', 'status' => 'recorded',
             'confirmed_by_user_id' => $instructor->id, 'occurred_at' => now()->subDays(8)]
        );
        $ready->feedback()->firstOrCreate(
            ['author_user_id' => $mentor->id, 'kind' => 'pitch_ready'],
            ['author_role' => 'mentor', 'body' => 'Evidence story is clear and the funding ask matches the pilot plan. Ready to pitch.', 'status' => 'open']
        );
        $gate->evaluate($ready->fresh());

        $secondProject = Project::updateOrCreate(['slug' => 'second-center-project'], [
            'organization_id' => $second->id, 'name' => 'Second Center Project',
            'summary' => 'Project kept inside the second organization scope.',
            'problem' => 'Local services need a shared booking board.',
            'visibility' => 'private',
        ]);
        $secondProject->members()->updateOrCreate(['user_id' => $secondLearner->id], ['role' => 'founder', 'status' => 'active']);
        $gate->evaluate($secondProject->fresh());
    }

    /**
     * BR-008 sample profiles: headline/introduction plus one self-declared
     * external credential for the four walkable sample users, then badge
     * backfill from the evidence seeded above. Idempotent; a headline or
     * introduction the user has since edited is left alone.
     */
    private function seedProfilesAndBadges(User $learner, User $mentor, User $investor): void
    {
        $founderReady = User::where('email', 'founder-ready@brewrise.test')->first();

        $samples = [
            [$learner, 'Aspiring founder learning customer discovery',
                'Working through the Founder Foundations path and testing a pre-order idea for small coffee shops.',
                'Customer Discovery Workshop Certificate', 'Startup School Online', '2026-11-15'],
            [$founderReady, 'Founder building billing tools for small studios',
                'Completed the foundation path, confirmed problem evidence with eight studio interviews, and reached the founder-ready gate.',
                'Product Management Fundamentals', 'Open Learning Institute', '2026-10-02'],
            [$mentor, 'Verified mentor for early-stage founders',
                'Helps founders sharpen problem evidence and pitch readiness before they meet investors.',
                'Certified Startup Mentor', 'Mentor Network Association', '2026-08-20'],
            [$investor, 'Early-stage investor in local service businesses',
                'Backs founder-ready projects with confirmed evidence and a clear funding ask.',
                'Angel Investing Basics', 'Investor Education Forum', '2026-09-11'],
        ];

        foreach ($samples as [$user, $headline, $introduction, $title, $issuer, $issuedOn]) {
            if (! $user) {
                continue;
            }
            $profile = $user->profile()->firstOrCreate([]);
            $updates = [];
            if (blank($profile->headline) || $profile->headline === $user->name) {
                $updates['headline'] = $headline;
            }
            if (blank($profile->introduction)) {
                $updates['introduction'] = $introduction;
            }
            if ($updates !== []) {
                $profile->update($updates);
            }
            $user->externalCredentials()->firstOrCreate(
                ['title' => $title, 'issuer' => $issuer],
                ['trust_label' => 'self_declared', 'issued_on' => $issuedOn]
            );
        }

        app(BadgeAwarder::class)->backfill();
    }

    private function user(string $name, string $email): User
    {
        $user = User::updateOrCreate(['email' => $email], [
            'name' => $name, 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active',
        ]);
        $user->profile()->updateOrCreate([], ['headline' => $name]);

        return $user;
    }

    private function membership(User $user, Organization $organization, string $role): void
    {
        $user->organizationMemberships()->updateOrCreate(
            ['organization_id' => $organization->id, 'membership_role' => $role],
            ['status' => 'active']
        );
    }
private function seedInvestments(Organization $anchor, User $instructor, User $mentor, User $investor): void
    {
        $ready = Project::where('slug', 'studio-ledger')->first();
        $founder = User::where('email', 'founder-ready@brewrise.test')->first();
        if (! $ready || ! $founder) return;

        // Accepted connection with terms proposed and confirmed by the investor side;
        // the founding team still confirms to complete the two-sided flow.
        $connection = InvestorConnection::updateOrCreate(
            ['project_id' => $ready->id, 'investor_user_id' => $investor->id],
            ['status' => 'accepted', 'message' => 'Interested in the pilot plan and studio onboarding.',
             'responded_by_user_id' => $founder->id, 'responded_at' => now()->subDays(2)]
        );
        InvestmentCommitment::updateOrCreate(
            ['investor_connection_id' => $connection->id],
            ['project_id' => $ready->id, 'investor_user_id' => $investor->id,
             'proposed_by_user_id' => $investor->id, 'amount' => 25000, 'currency' => 'USD',
             'type' => 'convertible', 'note' => 'Pre-seed for product build and pilot onboarding.',
             'status' => 'partially_confirmed', 'investor_confirmed_at' => now()->subDay()]
        );

        // A second verified investor with a pending request, so the founder inbox is walkable.
        $investor2 = $this->user('Second Investor', 'investor2@brewrise.test');
        $investor2->roleProfiles()->updateOrCreate(['role' => 'investor'],
            ['status' => 'active', 'verification_status' => 'verified', 'current_gate' => 'verified']);
        InvestorConnection::updateOrCreate(
            ['project_id' => $ready->id, 'investor_user_id' => $investor2->id],
            ['status' => 'pending', 'message' => 'Following the studio tools space; open to a conversation.']
        );

        // A confirmed commitment example so the investor portfolio shows real data.
        $gate = app(FounderReadyGate::class);
        $funded = Project::updateOrCreate(['slug' => 'harbor-booking'], [
            'organization_id' => $anchor->id, 'name' => 'Harbor Booking',
            'summary' => 'Shared booking board for small tour operators.',
            'problem' => 'Small tour operators double-book boats across chat threads.',
            'target_customer' => 'Tour operators with two to five boats.',
            'solution' => 'One booking board with capacity rules per boat.',
            'business_model' => 'Monthly subscription per operator.',
            'funding_ask' => 'USD 15,000 for pilot launch.',
            'visibility' => 'public',
        ]);
        $funded->members()->updateOrCreate(['user_id' => $founder->id], ['role' => 'founder', 'status' => 'active']);
        $funded->mentors()->updateOrCreate(['mentor_user_id' => $mentor->id],
            ['status' => 'active', 'scope' => 'Pitch readiness review.']);
        $funded->evidence()->updateOrCreate(
            ['user_id' => $founder->id, 'kind' => 'problem_evidence', 'title' => 'Six operator interviews'],
            ['organization_id' => $anchor->id, 'subject_type' => 'project', 'subject_id' => $funded->id,
             'description' => 'Interview notes confirmed during cohort review.',
             'trust_label' => 'confirmed_by_related_party', 'status' => 'recorded',
             'confirmed_by_user_id' => $instructor->id, 'occurred_at' => now()->subDays(6)]
        );
        $funded->feedback()->firstOrCreate(
            ['author_user_id' => $mentor->id, 'kind' => 'pitch_ready'],
            ['author_role' => 'mentor', 'body' => 'Pilot scope is clear and the ask matches the launch plan.', 'status' => 'open']
        );
        $gate->evaluate($funded->fresh());
        $fundedConnection = InvestorConnection::updateOrCreate(
            ['project_id' => $funded->id, 'investor_user_id' => $investor->id],
            ['status' => 'accepted', 'message' => 'Ready to support the pilot launch.',
             'responded_by_user_id' => $founder->id, 'responded_at' => now()->subDays(4)]
        );
        InvestmentCommitment::updateOrCreate(
            ['investor_connection_id' => $fundedConnection->id],
            ['project_id' => $funded->id, 'investor_user_id' => $investor->id,
             'proposed_by_user_id' => $investor->id, 'amount' => 15000, 'currency' => 'USD',
             'type' => 'equity', 'note' => 'Pilot launch commitment recorded by both sides.',
             'status' => 'confirmed', 'investor_confirmed_at' => now()->subDays(3),
             'founder_confirmed_at' => now()->subDays(3),
             'founder_confirmed_by_user_id' => $founder->id, 'confirmed_at' => now()->subDays(3)]
        );
        $funded->update(['stage' => 'funded', 'pitch_status' => 'funded']);
    }
}
