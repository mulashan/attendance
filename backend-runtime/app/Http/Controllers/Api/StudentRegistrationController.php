<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreStudentRequest;
use App\Models\Student;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class StudentRegistrationController extends Controller
{
    public function store(StoreStudentRequest $request): JsonResponse
    {
        $student = DB::transaction(function () use ($request) {
            $student = Student::create([
                'name' => $request->string('name')->toString(),
                'training_status' => 'pending',
            ]);

            foreach ($request->file('face_images') as $index => $image) {
                $path = $image->store("student-faces/{$student->id}", 'public');

                $student->faceImages()->create([
                    'capture_order' => $index + 1,
                    'image_path' => $path,
                ]);
            }

            return $student->load('faceImages');
        });

        return response()->json([
            'message' => 'Mwanafunzi na picha zake zimehifadhiwa.',
            'student' => [
                'id' => $student->id,
                'name' => $student->name,
                'training_status' => $student->training_status,
                'face_images_count' => $student->faceImages->count(),
                'face_images' => $student->faceImages->map(fn ($image) => [
                    'capture_order' => $image->capture_order,
                    'image_url' => Storage::disk('public')->url($image->image_path),
                ]),
            ],
        ], 201);
    }
}

