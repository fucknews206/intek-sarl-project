<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Services\ClientSmsService;

class SmsDiagnosticCommand extends Command
{
    protected $signature = 'sms:diagnose {recipient=+237699001122}';

    protected $description = "Diagnostic d'envoi SMS réel via Africa's Talking ou Twilio.";

    public function handle(ClientSmsService $smsService): int
    {
        $recipient = $this->argument('recipient');
        $provider  = (string) config('services.sms.provider', '');

        $this->info('==================================================');
        $this->info('SMS DIAGNOSTIC — InTek SAV');
        $this->info('==================================================');
        $this->line("Timestamp           : " . now()->toIso8601String());
        $this->line("Provider            : " . ($provider ?: 'NOT CONFIGURED'));

        if (strtolower($provider) === 'africastalking') {
            $username  = (string) config('services.sms.at_username', '');
            $apiKey    = (string) config('services.sms.at_api_key', '');
            $from      = (string) config('services.sms.at_from', '');
            $maskedKey = $apiKey ? (substr($apiKey, 0, 9) . '...' . substr($apiKey, -8)) : 'NOT SET';

            $this->line("AT Username         : " . ($username ?: 'NOT SET'));
            $this->line("AT API Key          : {$maskedKey}");
            $this->line("Sender ID (From)    : " . ($from ?: 'DEFAULT (System)'));
        } else {
            $sid       = (string) config('services.sms.twilio_sid', '');
            $from      = (string) config('services.sms.twilio_from', '');
            $maskedSid = $sid ? (substr($sid, 0, 4) . str_repeat('*', max(0, strlen($sid) - 8)) . substr($sid, -4)) : 'NOT SET';

            $this->line("Account SID         : {$maskedSid}");
            $this->line("Auth Token          : " . (config('services.sms.twilio_token') ? 'SET (hidden)' : 'NOT SET — AUTH WILL FAIL'));
            $this->line("From                : " . ($from ?: 'NOT SET'));
        }

        $this->line("Recipient           : {$recipient}");
        $this->info('--------------------------------------------------');

        if (!$provider || in_array(strtolower($provider), ['', 'simulation'], true)) {
            $this->warn('SMS_PROVIDER non configuré — mode simulation uniquement.');
            $this->line("Authentication      : N/A (aucun fournisseur configuré)");
            $this->line("Transport           : N/A");
            $this->line("Provider acceptance : N/A");
            $this->line("Message SID         : N/A");
            $this->line("Status              : SIMULATION");
            $this->line("Error               : Configurer SMS_PROVIDER=africastalking ou twilio dans .env");
            $this->info('==================================================');
            return Command::FAILURE;
        }

        $messageText = "InTek SAV — Test Diagnostic SMS " . now()->format('d/m/Y H:i:s');
        $result = $smsService->send($recipient, $messageText);

        $isFailed    = $result['status'] === 'failed';
        $errorLower  = strtolower($result['error_message'] ?? '');
        $isAuthError = str_contains($errorLower, 'authenticate')
                    || str_contains($errorLower, 'unauthorized')
                    || str_contains($errorLower, '401')
                    || str_contains($errorLower, 'invalid key')
                    || str_contains($errorLower, 'incomplète');

        $authStatus       = $isFailed && $isAuthError ? 'FAILED (credentials rejected)' : ($isFailed ? 'UNKNOWN' : 'SUCCESS');
        $transportStatus  = $isFailed ? 'FAILED' : 'SUCCESS';
        $acceptanceStatus = in_array($result['status'], ['queued', 'accepted', 'sending', 'sent', 'delivered'], true) ? 'SUCCESS' : 'FAILED';

        $this->line("Authentication      : {$authStatus}");
        $this->line("Transport           : {$transportStatus}");
        $this->line("Provider acceptance : {$acceptanceStatus}");
        $this->line("Message ID / SID    : " . ($result['provider_message_id'] ?: 'N/A'));
        $this->line("Status              : " . strtoupper($result['status']));
        $this->line("Message             : " . $result['message_text']);

        if (!empty($result['error_message'])) {
            $this->error("Error               : " . $result['error_message']);
        } else {
            $this->line("Error               : none");
        }

        $this->info('==================================================');

        return $isFailed ? Command::FAILURE : Command::SUCCESS;
    }
}
