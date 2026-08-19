<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Services\ClientEmailService;

class MailDiagnosticCommand extends Command
{
    protected $signature = 'mail:diagnose {recipient=expertsgp803@gmail.com}';

    protected $description = "Diagnostic d'envoi e-mail réel via le transport configuré dans .env.";

    public function handle(ClientEmailService $emailService): int
    {
        $recipient = $this->argument('recipient');
        $mailer = (string) config('mail.default', 'log');
        $host = (string) config('mail.mailers.smtp.host', '127.0.0.1');
        $port = (string) config('mail.mailers.smtp.port', '2525');
        // Laravel 11 uses MAIL_SCHEME (tls/ssl/null). Fallback to MAIL_ENCRYPTION for legacy.
        $scheme = (string) (config('mail.mailers.smtp.scheme') ?: env('MAIL_ENCRYPTION') ?: 'none');
        $fromAddress = (string) config('mail.from.address', 'hello@example.com');
        $fromName = (string) config('mail.from.name', 'InTek SAV');
        $username = (string) config('mail.mailers.smtp.username', '');

        $this->info('==================================================');
        $this->info('DIAGNOSTIC TRANSPORT E-MAIL — InTek SAV');
        $this->info('==================================================');
        $this->line("Timestamp           : " . now()->toIso8601String());
        $this->line("Mailer              : {$mailer}");
        $this->line("Provider            : " . ($host === 'smtp.gmail.com' ? 'Gmail SMTP' : $host));
        $this->line("Host                : {$host}");
        $this->line("Port                : {$port}");
        $this->line("Encryption          : " . strtoupper($scheme));
        $this->line("Sender              : {$fromName} <{$fromAddress}>");
        $this->line("Username configured : " . ($username ? 'YES' : 'NOT SET'));
        $this->line("Password configured : " . (config('mail.mailers.smtp.password') ? 'YES (hidden)' : 'NOT SET — AUTH WILL FAIL'));
        $this->line("Recipient           : {$recipient}");
        $this->info('--------------------------------------------------');

        if (in_array($mailer, ['log', 'array'], true)) {
            $this->warn("Driver '{$mailer}' détecté — mode simulation, aucun envoi réseau.");
            $this->line("Authentication      : N/A (driver local)");
            $this->line("Transport           : N/A (driver local)");
            $this->line("Provider acceptance : N/A (driver local)");
            $this->line("Provider Message ID : N/A");
            $this->info('==================================================');
            return Command::SUCCESS;
        }

        $subject = "InTek SAV — Test Diagnostic " . now()->format('d/m/Y H:i');
        $messageText = "Ceci est un message de test automatique envoyé depuis le système InTek SAV pour vérifier le transport e-mail réel.";

        $result = $emailService->send($recipient, $subject, $messageText);

        $isFailed = $result['status'] === 'failed';
        $isAuth   = str_contains(strtolower($result['error_message'] ?? ''), '535')
                 || str_contains(strtolower($result['error_message'] ?? ''), 'authenticate')
                 || str_contains(strtolower($result['error_message'] ?? ''), 'badcredentials');

        $this->line("Authentication      : " . ($isAuth ? 'FAILED (credentials rejected)' : ($isFailed ? 'UNKNOWN' : 'SUCCESS')));
        $this->line("Transport           : " . ($isFailed ? 'FAILED' : 'SUCCESS'));
        $this->line("Provider acceptance : " . (in_array($result['status'], ['accepted', 'delivered'], true) ? 'SUCCESS' : ($isFailed ? 'FAILED' : 'UNKNOWN')));
        $this->line("Provider Message ID : " . ($result['provider_message_id'] ?: 'N/A'));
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
