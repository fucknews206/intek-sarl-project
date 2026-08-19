<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\TicketController;
use App\Http\Controllers\Api\AssignmentController;
use App\Http\Controllers\Api\CommentController;
use App\Http\Controllers\Api\PdfController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\EquipmentController;
use App\Http\Controllers\Api\WorkflowController;
use Illuminate\Support\Facades\Broadcast;

// Public routes
Route::post('/login', [AuthController::class, 'login']);

// Protected routes
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/broadcasting/auth', function (Request $request) {
        return Broadcast::auth($request);
    });

    // Auth
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'user']);

    // Dashboard
    Route::get('/dashboard', [TicketController::class, 'dashboard']);
    Route::get('/tickets/{ticket}/recommendations', [AssignmentController::class, 'recommendations'])
        ->middleware('permission:assign_tickets');

    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::put('/notifications/read-all', [NotificationController::class, 'markAllAsRead']);
    Route::put('/notifications/{notification}/read', [NotificationController::class, 'markAsRead']);

    Route::get('/equipments', [EquipmentController::class, 'index']);
    Route::get('/equipments/serial/{serial}', [EquipmentController::class, 'lookupBySerial']);
    Route::get('/equipments/{equipment}', [EquipmentController::class, 'show']);
    Route::get('/equipments/{equipment}/qr', [EquipmentController::class, 'qr']);
    Route::post('/equipments', [EquipmentController::class, 'store'])->middleware('permission:create_tickets');
    Route::get('/tickets/{ticket}/workflow', [WorkflowController::class, 'show']);
    Route::post('/tickets/{ticket}/workflow/advance', [WorkflowController::class, 'advance']);

    // Tickets
    Route::get('/tickets', [TicketController::class, 'index']);
    Route::get('/tickets/{ticket}', [TicketController::class, 'show']);
    Route::post('/tickets', [TicketController::class, 'store'])
        ->middleware('permission:create_tickets');
    Route::put('/tickets/{ticket}/status', [TicketController::class, 'updateStatus']);
    Route::post('/tickets/{ticket}/hold-requests', [TicketController::class, 'requestHold']);
    Route::put('/tickets/{ticket}/hold-requests/{statusRequest}', [TicketController::class, 'reviewHold'])
        ->middleware('role:Chef de Service');

    // Accountability Engine Real-Time Monitor
    Route::get('/accountability/alerts', function (\App\Services\AccountabilityService $service) {
        return response()->json($service->inspectAllTickets());
    })->middleware('role:Chef de Service');
    Route::get('/accountability/my-alerts', function (Request $request, \App\Services\AccountabilityService $service) {
        return response()->json($service->inspectForUser($request->user()));
    })->middleware('role:Chef de Service|Technicien');

    // Assignments
    Route::post('/tickets/{ticket}/assign', [AssignmentController::class, 'store'])
        ->middleware('permission:assign_tickets');
    Route::get('/technicians', [AssignmentController::class, 'technicians']);

    // Comments
    Route::post('/tickets/{ticket}/comments', [CommentController::class, 'store'])
        ->middleware('permission:add_comments');
    Route::put('/tickets/{ticket}/comments/{comment}', [CommentController::class, 'update'])
        ->middleware('permission:add_comments');

    Route::post('/tickets/{ticket}/notify-client', [TicketController::class, 'notifyClient']);
    Route::post('/tickets/{ticket}/communications/email', [TicketController::class, 'sendEmailCommunication']);
    Route::post('/tickets/{ticket}/communications/sms', [TicketController::class, 'sendSmsCommunication']);
    Route::get('/tickets/{ticket}/communications', [TicketController::class, 'getCommunicationsHistory']);

    // PDF
    Route::get('/tickets/{ticket}/pdf', [PdfController::class, 'generate']);

    // Accessories list
    Route::get('/accessories', function () {
        return response()->json(\App\Models\Accessory::all());
    });

    // Brands and models
    Route::get('/brands', function () {
        return response()->json(\App\Models\Brand::with('models')->get());
    });

    // Admin only
    Route::middleware('role:Administrateur')->group(function () {
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::put('/users/{user}', [UserController::class, 'update']);
        Route::delete('/users/{user}', [UserController::class, 'destroy']);
        Route::get('/audit-logs', [UserController::class, 'auditLogs']);
    });

    // Le Chef de Service gère son équipe sans accéder à l'administration globale.
    Route::middleware('permission:manage_technicians')->group(function () {
        Route::get('/technicians/metrics', [AssignmentController::class, 'metrics']);
        Route::post('/technicians', [AssignmentController::class, 'create']);
        Route::put('/technicians/{technician}', [AssignmentController::class, 'update']);
        Route::put('/technicians/{technician}/active', [AssignmentController::class, 'setActive']);
    });
});
