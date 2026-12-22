<?php

namespace Database\Seeders;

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
