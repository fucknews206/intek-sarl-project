<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Comment;
use App\Models\Ticket;
use App\Models\ActivityLog;
use App\Models\CommentRevision;
use App\Models\User;
use App\Notifications\TicketWorkflowNotification;
use Illuminate\Support\Facades\DB;

class CommentController extends Controller
{
    public function store(Request $request, Ticket $ticket)
    {
        $data = $request->validate([
            'content' => 'required|string|max:10000',
            'type' => 'nullable|in:diagnostic,technical_report,comment,service_note',
        ]);

        $user = $request->user();
        abort_if($ticket->current_status === 'FERMÉ', 422, 'Un ticket fermé ne peut plus recevoir de commentaire.');
        if ($user->hasAnyRole(['ADS', 'Administrateur'])) {
            abort(403, 'Les ADS et administrateurs ne peuvent pas ajouter de commentaires techniques.');
        }
        $isAssignedTechnician = $ticket->assignments()
            ->where('technician_id', $user->technician?->id)
            ->exists();

        $type = $request->input('type', 'comment');
        if ($user->hasRole('Chef de Service') && ! in_array($type, ['comment', 'service_note'], true)) {
            abort(422, 'Le Chef de Service publie une note de service.');
        }
        if ($user->hasRole('Technicien') && ! $isAssignedTechnician) {
            abort(403, 'Seul le technicien affecté peut commenter ce ticket.');
        }
        if (in_array($type, ['diagnostic', 'technical_report'], true) && (! $isAssignedTechnician || ! $user->hasRole('Technicien'))) {
            abort(403, 'Seul le technicien affecté peut ajouter un diagnostic.');
        }

        $comment = DB::transaction(function () use ($ticket, $user, $data, $type, $isAssignedTechnician, $request) {
            // A technician has one current technical comment per ticket. Subsequent
            // submissions revise it instead of adding another active comment.
            $existing = $isAssignedTechnician
                ? Comment::where('ticket_id', $ticket->id)->where('user_id', $user->id)->latest('updated_at')->first()
                : null;
            $wasUpdated = (bool) $existing;
            if ($existing) {
                CommentRevision::create(['comment_id' => $existing->id, 'edited_by' => $user->id, 'content' => $existing->content]);
                $existing->update([
                    'content' => $data['content'],
                    'type' => $type === 'service_note' ? 'comment' : $type,
                    'edited_at' => now(),
                ]);
                $comment = $existing->fresh();
            } else {
                $comment = Comment::create([
                    'ticket_id' => $ticket->id,
                    'user_id' => $user->id,
                    'content' => $data['content'],
                    'type' => $type === 'service_note' ? 'comment' : $type,
                    // A Chef's service note is deliberately ADS-visible; technician notes remain internal.
                    'is_internal' => ! $user->hasRole('Chef de Service'),
                ]);
            }
            if ($isAssignedTechnician && ! $ticket->accepted_at) $ticket->update(['accepted_at' => now()]);

            ActivityLog::create([
                'user_id' => $user->id,
                'action' => $wasUpdated ? 'Modification de Commentaire' : 'Ajout de Commentaire',
                'description' => "Commentaire ({$type}) ".($wasUpdated ? 'mis à jour' : 'ajouté')." au ticket n° {$ticket->ticket_number}.",
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            DB::afterCommit(fn () => $this->notifyCommentRecipients($ticket, $comment, $user, $wasUpdated));
            return $comment;
        });

        return response()->json($comment->load('user'), 201);
    }

    /** Notify only people allowed to open this comment. Administrators remain audit-only. */
    private function notifyCommentRecipients(Ticket $ticket, Comment $comment, User $author, bool $wasUpdated = false): void
    {
        if ($author->hasRole('Technicien')) {
            $recipients = User::role('Chef de Service')->get();
            $title = $wasUpdated ? 'Commentaire technique mis à jour' : 'Nouveau commentaire technique';
            $message = ($wasUpdated ? 'Le commentaire technique a été mis à jour' : 'Nouveau commentaire technique')." sur le ticket numéro {$ticket->ticket_number}.";
        } else { // Only Chef can reach this branch (ADS/Admin are rejected above).
            $recipients = $ticket->assignments()->with('technician.user')->get()->pluck('technician.user')->filter();
            $title = 'Nouveau commentaire du Chef de Service';
            $message = "Nouveau commentaire du Chef de Service sur le ticket numéro {$ticket->ticket_number}.";
        }

        // ADS only receive service notes, never an internal technical comment.
        if (! $comment->is_internal) {
            $recipients = $recipients->merge(User::role('ADS')->get());
        }

        $recipients->unique('id')->where('id', '!=', $author->id)->each->notify(
            new TicketWorkflowNotification($ticket, $title, $message, 'comment')
        );
    }

    public function update(Request $request, Ticket $ticket, Comment $comment)
    {
        abort_unless($comment->ticket_id === $ticket->id, 404);
        $request->validate(['content' => 'required|string']);
        $user = $request->user();
        abort_if($user->hasAnyRole(['ADS', 'Administrateur']), 403, 'Les ADS et administrateurs ne peuvent pas modifier de commentaires techniques.');
        abort_unless($comment->user_id === $user->id, 403);
        CommentRevision::create(['comment_id' => $comment->id, 'edited_by' => $user->id, 'content' => $comment->content]);
        $comment->update(['content' => $request->content, 'edited_at' => now()]);
        DB::afterCommit(fn () => $this->notifyCommentRecipients($ticket, $comment->fresh(), $user, true));
        return response()->json($comment->fresh()->load('user', 'revisions'));
    }
}
