<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\LearningController;
use App\Http\Controllers\Api\OrganizationMemberController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class)->name('health');

Route::get('/learning-paths', [LearningController::class, 'paths']);
Route::get('/learning-paths/{learningPath}', [LearningController::class, 'path']);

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
    Route::get('/instructor/submissions', [LearningController::class, 'instructorQueue']);
    Route::post('/instructor/submissions/{submission}/review', [LearningController::class, 'reviewSubmission']);
});
