<?php

namespace App\Services;

use App\Models\Technician;
use App\Models\Ticket;
use Carbon\Carbon;

class SlaService
{
    public const HOURS = 48;

    public function dueAt(Ticket $ticket): Carbon
    {
        return $ticket->sla_due_at ?: Carbon::parse($ticket->deposit_date ?: $ticket->created_at)->addHours(self::HOURS);
    }

    public function payload(Ticket $ticket): array
    {
        $dueAt = $this->dueAt($ticket);
        $startedAt = Carbon::parse($ticket->deposit_date ?: $ticket->created_at);
        if ($ticket->resolved_at) {
            $elapsed = $startedAt->diffInSeconds($ticket->resolved_at);
            return [
                'due_at' => $dueAt->toIso8601String(),
                'remaining_seconds' => max(0, $ticket->resolved_at->diffInSeconds($dueAt, false)),
                'elapsed_seconds' => $elapsed,
                'stopped' => true,
                'resolved_at' => $ticket->resolved_at->toIso8601String(),
                'overdue' => $ticket->resolved_at->greaterThan($dueAt),
                'color' => $ticket->resolved_at->greaterThan($dueAt) ? 'overdue' : 'green',
                'label' => sprintf('%dJ %02dH %02dM %02dS', intdiv($elapsed, 86400), intdiv($elapsed % 86400, 3600), intdiv($elapsed % 3600, 60), $elapsed % 60),
            ];
        }
        $seconds = Carbon::now()->diffInSeconds($dueAt, false);
        $absolute = abs($seconds);
        $color = $seconds < 0 ? 'overdue' : ($seconds < 4 * 3600 ? 'red' : ($seconds < 12 * 3600 ? 'orange' : ($seconds < 24 * 3600 ? 'yellow' : 'green')));

        return [
            'due_at' => $dueAt->toIso8601String(),
            'remaining_seconds' => $seconds,
            'stopped' => false,
            'overdue' => $seconds < 0,
            'color' => $color,
            'label' => sprintf('%s%dJ %02dH %02dM %02dS', $seconds < 0 ? 'SLA EXPIRÉ — ' : '', intdiv($absolute, 86400), intdiv($absolute % 86400, 3600), intdiv($absolute % 3600, 60), $absolute % 60),
        ];
    }

    public function recommend(Ticket $ticket): array
    {
        $category = $ticket->devices()->value('category');
        $technicians = Technician::query()->where('is_active', true)->with('user', 'skills')->get();
        $specialists = $category ? $technicians->filter(fn (Technician $technician) => $technician->skills->contains('category', $category)) : collect();
        return ($specialists->isNotEmpty() ? $specialists : $technicians)->map(function (Technician $technician) use ($category) {
                $assignments = $technician->assignments()->with('ticket')->get();
                $open = $assignments->filter(fn ($a) => $a->ticket && $a->ticket->current_status !== 'FERMÉ')->count();
                $closed = $assignments->filter(fn ($a) => $a->ticket && $a->ticket->current_status === 'FERMÉ');
                $late = $assignments->filter(fn ($a) => $a->ticket && $a->ticket->sla_due_at && $a->ticket->sla_due_at->isPast() && $a->ticket->current_status !== 'FERMÉ')->count();
                $skill = $category ? $technician->skills->contains('category', $category) : false;
                $success = $assignments->count() ? round(($closed->count() / $assignments->count()) * 100) : 100;
                $durations = $closed->filter(fn ($a) => $a->ticket && $a->ticket->deposit_date && $a->ticket->resolved_at)
                    ->map(fn ($a) => $a->ticket->deposit_date->diffInMinutes($a->ticket->resolved_at));
                $averageMinutes = $durations->isEmpty() ? null : round($durations->avg());
                
                // Score de recommandation (Base 100)
                $capacity = max(1, $technician->max_active_tickets);
                $availability = max(0, 1 - ($open / $capacity));
                $levelBonus = match ($technician->competence_level) { 'Senior' => 12, 'Intermédiaire' => 7, default => 3 };
                $score = ($skill ? 45 : 0) + ($success * 0.30) + ($availability * 20) + $levelBonus - ($late * 20);
                if ($averageMinutes !== null && $averageMinutes > 0) {
                    $score -= min(15, round($averageMinutes / 120, 1));
                }
                $finalScore = round(max(5, $score), 1);

                $reasons = [];
                if ($skill) {
                    $reasons[] = "Expert certifié sur la catégorie {$category}";
                } else if ($category) {
                    $reasons[] = "Compétence générale (Polyvalent)";
                }
                
                if ($open >= $capacity) {
                    $reasons[] = "Capacité atteinte ({$open}/{$capacity})";
                } elseif ($open === 0) {
                    $reasons[] = "Disponibilité immédiate (0 ticket actif)";
                } else {
                    $reasons[] = "Charge modérée ({$open} ticket(s) en cours)";
                }
                $reasons[] = "Niveau : {$technician->competence_level} · capacité : {$open}/{$capacity}";

                $reasons[] = "Taux de respect des engagements : {$success}%";
                if ($averageMinutes !== null) {
                    $hours = round($averageMinutes / 60, 1);
                    $reasons[] = "Temps moyen d'intervention : {$hours}h";
                }
                if ($late === 0) {
                    $reasons[] = "Aucun retard enregistré";
                } else {
                    $reasons[] = "Attention : {$late} retard(s)";
                }

                $explanation = $skill 
                    ? "Recommandé en priorité : Spécialiste {$category} avec une charge de {$open} ticket(s) actif(s) et un taux de réussite de {$success}%."
                    : "Disponible pour prise en charge : Charge de {$open} ticket(s) actif(s) avec un taux de réussite de {$success}%.";

                return [
                    'technician' => $technician,
                    'score' => $finalScore,
                    'open_tickets' => $open,
                    'success_rate' => $success,
                    'late_tickets' => $late,
                    'average_repair_minutes' => $averageMinutes,
                    'specialty_match' => $skill,
                    'competence_level' => $technician->competence_level,
                    'max_active_tickets' => $capacity,
                    'reasons' => $reasons,
                    'explanation' => $explanation,
                ];
            })->sortByDesc('score')->values()->all();
    }
}
