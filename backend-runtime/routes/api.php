<?php

use App\Http\Controllers\Api\AttendanceRecognitionController;
use App\Http\Controllers\Api\StudentRegistrationController;
use Illuminate\Support\Facades\Route;

Route::post('/students/register', [StudentRegistrationController::class, 'store']);
Route::post('/attendance/recognize', [AttendanceRecognitionController::class, 'store']);

