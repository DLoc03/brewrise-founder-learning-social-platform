<?php

namespace Database\Seeders;

use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\LearningPath;
use App\Models\Organization;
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
