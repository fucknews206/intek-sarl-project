<?php

namespace Tests\Unit;

use App\Models\Ticket;
use App\Services\SlaService;
use Carbon\Carbon;
use Tests\TestCase;

class SlaServiceTest extends TestCase
{
    public function test_it_formats_and_colours_remaining_sla_time(): void
    {
        $ticket = new Ticket(['sla_due_at' => Carbon::now()->addHours(3)->addMinutes(20)]);
        $payload = app(SlaService::class)->payload($ticket);

        $this->assertFalse($payload['overdue']);
        $this->assertSame('red', $payload['color']);
        $this->assertStringContainsString('03H', $payload['label']);
    }

    public function test_it_marks_an_expired_ticket_as_overdue(): void
    {
        $ticket = new Ticket(['sla_due_at' => Carbon::now()->subMinute()]);
        $payload = app(SlaService::class)->payload($ticket);

        $this->assertTrue($payload['overdue']);
        $this->assertSame('overdue', $payload['color']);
    }

    public function test_it_freezes_the_elapsed_duration_when_ticket_is_resolved(): void
    {
        $ticket = new Ticket(['deposit_date' => Carbon::now()->subHours(13)->subMinutes(37), 'sla_due_at' => Carbon::now()->addHours(34), 'resolved_at' => Carbon::now()]);
        $payload = app(SlaService::class)->payload($ticket);
        $this->assertTrue($payload['stopped']);
        $this->assertStringContainsString('13H 37M', $payload['label']);
    }
}
