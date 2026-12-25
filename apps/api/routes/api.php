<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AssignmentController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\InvestmentController;
use App\Http\Controllers\Api\LearningController;
use App\Http\Controllers\Api\OrganizationMemberController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\SubmissionController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class)->name('health');

Route::get('/learning-paths', [LearningController::class, 'paths']);
Route::get('/learning-paths/{learningPath}', [LearningController::class, 'path']);

Route::get('/projects/{project}', [ProjectController::class, 'show']);
// Optional-auth: visibility (public/members/private) is enforced in the controller.
Route::get('/profiles/{user}', [ProfileController::class, 'show']);
Route::get('/profiles/{user}/badges/{badgeAward}', [ProfileController::class, 'showBadge']);
Route::post('/auth/register', [AuthController::class, 'register']);
Route::post('/auth/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/context', [AuthController::class, 'switchContext']);
    Route::get('/organizations/{organization}/members', [OrganizationMemberController::class, 'index']);
    Route::get('/learning/my', [LearningController::class, 'myLearning']);
    Route::post('/cohorts/{cohort}/enroll', [LearningController::class, 'enroll']);
    Route::get('/enrollments/{enrollment}', [LearningController::class, 'enrollment']);
    Route::post('/enrollments/{enrollment}/lessons/{lesson}/complete', [LearningController::class, 'completeLesson']);
    Route::post('/enrollments/{enrollment}/assignments/{assignment}/submit', [LearningController::class, 'submitAssignment']);
    Route::get('/enrollments/{enrollment}/assignments/{assignment}/draft', [SubmissionController::class, 'showDraft']);
    Route::put('/enrollments/{enrollment}/assignments/{assignment}/draft', [SubmissionController::class, 'saveDraft']);
    Route::delete('/enrollments/{enrollment}/assignments/{assignment}/draft', [SubmissionController::class, 'deleteDraft']);
    Route::post('/enrollments/{enrollment}/assignments/{assignment}/draft/attachments', [SubmissionController::class, 'storeDraftAttachment']);
    Route::delete('/enrollments/{enrollment}/assignments/{assignment}/draft/attachments/{attachment}', [SubmissionController::class, 'deleteDraftAttachment']);
    Route::get('/submission-attachments/{attachment}/download', [SubmissionController::class, 'download']);
    Route::get('/instructor/submissions', [LearningController::class, 'instructorQueue']);
    Route::post('/instructor/submissions/{submission}/review', [LearningController::class, 'reviewSubmission']);
    Route::get('/instructor/assignments', [AssignmentController::class, 'index']);
    Route::post('/instructor/assignments', [AssignmentController::class, 'store']);
    Route::patch('/instructor/assignments/{assignment}', [AssignmentController::class, 'update']);
    Route::delete('/instructor/assignments/{assignment}', [AssignmentController::class, 'destroy']);
    Route::post('/instructor/assignments/{assignment}/publish', [AssignmentController::class, 'publish']);
    Route::post('/instructor/assignments/{assignment}/archive', [AssignmentController::class, 'archive']);
    Route::post('/instructor/assignments/{assignment}/reopen', [AssignmentController::class, 'reopen']);
    Route::put('/instructor/assignments/{assignment}/cohort-deadlines/{cohort}', [AssignmentController::class, 'cohortDeadline']);
    Route::get('/instructor/assignments/{assignment}/learners', [AssignmentController::class, 'learners']);
    Route::get('/instructor/learners', [AssignmentController::class, 'courseLearners']);
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store']);
    Route::patch('/projects/{project}', [ProjectController::class, 'update']);
    Route::post('/projects/{project}/evidence', [ProjectController::class, 'addEvidence']);
    Route::post('/projects/{project}/evidence/{evidence}/confirm', [ProjectController::class, 'confirmEvidence']);
    Route::post('/projects/{project}/mentors', [ProjectController::class, 'inviteMentor']);
    Route::post('/projects/{project}/mentors/accept', [ProjectController::class, 'acceptMentor']);
    Route::post('/projects/{project}/feedback', [ProjectController::class, 'addFeedback']);
    Route::post('/projects/{project}/feedback/{feedback}/resolve', [ProjectController::class, 'resolveFeedback']);
    Route::get('/projects/{project}/gate-evaluations', [ProjectController::class, 'evaluations']);
    Route::get('/investor/projects', [InvestmentController::class, 'discover']);
    Route::get('/investor/portfolio', [InvestmentController::class, 'portfolio']);
    Route::post('/projects/{project}/connections', [InvestmentController::class, 'requestConnection']);
    Route::get('/connections', [InvestmentController::class, 'connections']);
    Route::post('/connections/{connection}/respond', [InvestmentController::class, 'respondConnection']);
    Route::post('/connections/{connection}/commitments', [InvestmentController::class, 'proposeCommitment']);
    Route::post('/commitments/{commitment}/confirm', [InvestmentController::class, 'confirmCommitment']);
    Route::post('/commitments/{commitment}/decline', [InvestmentController::class, 'declineCommitment']);
    Route::get('/notifications', [InvestmentController::class, 'notifications']);
    Route::get('/admin/overview', [AdminController::class, 'overview']);
    Route::get('/admin/approvals', [AdminController::class, 'approvals']);
    Route::post('/admin/approvals/role-profiles/{roleProfile}/decision', [AdminController::class, 'decideRoleProfile']);
    Route::post('/admin/approvals/organizations/{organization}/decision', [AdminController::class, 'decideOrganization']);
    Route::post('/admin/users/{user}/status', [AdminController::class, 'setUserStatus']);
    Route::get('/admin/rules', [AdminController::class, 'rules']);
    Route::post('/admin/rules', [AdminController::class, 'storeRule']);
    Route::patch('/admin/rules/{rule}', [AdminController::class, 'updateRule']);
    Route::get('/admin/audit-logs', [AdminController::class, 'auditLogs']);
    Route::get('/admin/organizations/{organization}/overview', [AdminController::class, 'organizationOverview']);
    Route::post('/admin/organizations/{organization}/members/{member}/status', [AdminController::class, 'setMemberStatus']);
    Route::patch('/profiles/{user}', [ProfileController::class, 'update']);
    Route::post('/profiles/{user}/credentials', [ProfileController::class, 'storeCredential']);
});
