<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceRecognitionController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'face_image' => ['required', 'image', 'mimes:jpg,jpeg,png', 'max:5120'],
        ]);

        return response()->json([
            'message' => 'Endpoint iko tayari kwa integration ya model ya face recognition.',
            'status' => 'pending_model_integration',
        ], 202);
    }
}

