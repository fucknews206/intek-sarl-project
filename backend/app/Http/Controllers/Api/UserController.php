<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\User;
use App\Models\Technician;
use App\Models\TechnicianSkill;
use App\Models\ActivityLog;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Role;

class UserController extends Controller
{
    public function index()
    {
        $users = User::with('roles')->get();
        return response()->json($users);
    }

    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'password' => 'required|string|min:8',
            'role' => 'required|in:Administrateur,ADS,Chef de Service,Technicien',
            'skills' => 'nullable|array',
            'skills.*' => 'string|max:255',
        ]);

        $user = DB::transaction(function () use ($request) {
            $user = User::create([
                'name' => $request->name,
                'email' => $request->email,
                'password' => Hash::make($request->password),
            ]);

            $user->assignRole($request->role);

            if ($request->role === 'Technicien') {
                $technician = Technician::create(['user_id' => $user->id]);
                foreach ($request->input('skills', []) as $skill) {
                    TechnicianSkill::create([
                        'technician_id' => $technician->id,
                        'category' => $skill,
                    ]);
                }
            }

            ActivityLog::create([
                'user_id' => $request->user()->id,
                'action' => 'Création Utilisateur',
                'description' => "Utilisateur {$user->name} créé avec le rôle {$request->role}.",
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            return $user;
        });

        return response()->json($user->load('roles'), 201);
    }

    public function auditLogs()
    {
        $logs = ActivityLog::with('user')
            ->orderBy('created_at', 'desc')
            ->paginate(50);

        return response()->json($logs);
    }

    public function update(Request $request, User $user)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email,'.$user->id,
            'role' => 'required|in:Administrateur,ADS,Chef de Service,Technicien',
            'password' => 'nullable|string|min:8',
            'is_active' => 'required|boolean',
        ]);
        DB::transaction(function () use ($request, $user, $data) {
            $changes = collect($data)->only(['name', 'email', 'is_active'])->all();
            if (! empty($data['password'])) $changes['password'] = Hash::make($data['password']);
            $user->update($changes);
            $user->syncRoles([$data['role']]);
            if ($data['role'] === 'Technicien') Technician::firstOrCreate(['user_id' => $user->id]);
            ActivityLog::create(['user_id' => $request->user()->id, 'action' => 'Modification utilisateur', 'description' => "Compte {$user->email} mis à jour.", 'ip_address' => $request->ip(), 'user_agent' => $request->userAgent()]);
        });
        return response()->json($user->fresh()->load('roles'));
    }

    public function destroy(Request $request, User $user)
    {
        abort_if($user->id === $request->user()->id, 422, 'Vous ne pouvez pas supprimer votre propre compte.');
        $email = $user->email;
        $user->delete();
        ActivityLog::create(['user_id' => $request->user()->id, 'action' => 'Suppression utilisateur', 'description' => "Compte {$email} supprimé.", 'ip_address' => $request->ip(), 'user_agent' => $request->userAgent()]);
        return response()->noContent();
    }
}
