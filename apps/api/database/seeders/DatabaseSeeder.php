<?php

namespace Database\Seeders;

use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\LearningPath;
use App\Models\EvidenceItem;
use App\Models\Organization;
use App\Models\Project;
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
        $learner->roleProfiles()->updateOrCreate(['role' => 'mentor'], ['status' => 'active', 'verification_status' => 'pending']);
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
                ]
            );
            $firstAssignment ??= $assignment;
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
}
