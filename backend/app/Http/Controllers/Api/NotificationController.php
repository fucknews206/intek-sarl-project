<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        $notifications = $user->notifications()->latest()->limit(30)->get();
        $ticketIds = $notifications->map(fn ($notification) => (int) ($notification->data['ticket_id'] ?? 0))
            ->filter()->unique();
        $statuses = Ticket::whereIn('id', $ticketIds)->pluck('current_status', 'id');

        // A new-ticket/assignment alert becomes invalid as soon as the ticket is
        // assigned or closed.  This also cleans up notifications created before
        // the explicit notification kinds were introduced.
        $notifications->filter(function ($notification) use ($statuses) {
            $data = $notification->data;
            $status = $statuses->get((int) ($data['ticket_id'] ?? 0));
            $text = "{$data['title']} {$data['message']}";
            $isChefTask = in_array($data['kind'] ?? null, ['chef_assignment', 'chef_reminder'], true)
                || preg_match('/nouveau ticket à affecter|escalade chef|n.a pas encore été assigné/i', $text);

            return $isChefTask && $status !== null && ! in_array($status, ['NOUVEAU', 'Nouveau'], true);
        })->whereNull('read_at')->each->markAsRead();

        return response()->json([
            'unread_count' => $user->unreadNotifications()->count(),
            'data' => $notifications,
        ]);
    }

    public function markAsRead(Request $request, string $notification)
    {
        $item = $request->user()->notifications()->findOrFail($notification);
        $item->markAsRead();

        return response()->json(['message' => 'Notification marquée comme lue.']);
    }

    public function markAllAsRead(Request $request)
    {
        $request->user()->unreadNotifications->markAsRead();

        return response()->json(['message' => 'Notifications marquées comme lues.']);
    }
}
