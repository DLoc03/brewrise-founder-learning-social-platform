<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;

class HealthController
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'service' => 'brewrise-api',
            'version' => trim((string) @file_get_contents(base_path('../../VERSION.md'))) ?: '0.0.0',
        ]);
    }
}
