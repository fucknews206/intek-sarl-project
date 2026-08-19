<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Throwable;

class ClientSmsService
{
    /**
     * Format and clean phone number into E.164 international format when possible.
     */
    public function formatPhoneNumber(string $phone): string
    {
        $clean = preg_replace('/[\s\.\-\(\)]+/', '', trim($phone));
        if (str_starts_with($clean, '00')) {
            $clean = '+' . substr($clean, 2);
        }
        if (!str_starts_with($clean, '+')) {
            if (preg_match('/^237\d{9}$/', $clean)) {
                $clean = '+' . $clean;
            } elseif (preg_match('/^[62]\d{8}$/', $clean)) {
                $clean = '+237' . $clean;
            } else {
                $clean = '+' . $clean;
            }
        }
        return $clean;
    }

    /**
     * Validate international phone format.
     */
    public function isValidPhoneNumber(string $phone): bool
    {
        $formatted = $this->formatPhoneNumber($phone);
        return (bool) preg_match('/^\+\d{8,15}$/', $formatted);
    }

    /**
     * @return array{
     *   status: string,
     *   provider_message_id: ?string,
     *   error_message: ?string,
     *   provider: string,
     *   message_text: string,
     *   recipient: string
     * }
     */
    public function send(string $recipient, string $message): array
    {
        $formattedRecipient = $this->formatPhoneNumber($recipient);

        if (!$this->isValidPhoneNumber($recipient)) {
            return [
                'status' => 'failed',
                'provider_message_id' => null,
                'error_message' => "Numéro de téléphone destinataire invalide ('{$recipient}'). Doit respecter le format international (ex: +237679130566).",
                'provider' => (string) config('services.sms.provider', 'none'),
                'message_text' => "Échec d'envoi SMS : Numéro invalide.",
                'recipient' => $recipient,
            ];
        }

        $provider = (string) config('services.sms.provider', '');

        if (!$provider || in_array(strtolower($provider), ['log', 'array', 'simulation'], true)) {
            return [
                'status' => 'simulation',
                'provider_message_id' => 'SIM-SMS-' . strtoupper(substr(md5(uniqid()), 0, 12)),
                'error_message' => null,
                'provider' => $provider ?: 'simulation',
                'message_text' => 'Mode simulation — aucun SMS réel n\'a été envoyé.',
                'recipient' => $formattedRecipient,
            ];
        }

        if (strtolower($provider) === 'twilio') {
            $sid = config('services.sms.twilio_sid');
            $apiKey = config('services.sms.twilio_api_key');
            $apiSecret = config('services.sms.twilio_api_secret');
            $token = config('services.sms.twilio_token');
            $from = config('services.sms.twilio_from');

            $secretsToSanitize = array_filter([$token, $apiSecret, $apiKey, $sid]);

            if (!$sid || !$from) {
                return [
                    'status' => 'failed',
                    'provider_message_id' => null,
                    'error_message' => 'Configuration Twilio incomplète (TWILIO_ACCOUNT_SID, TWILIO_FROM).',
                    'provider' => 'twilio',
                    'message_text' => 'Échec d\'envoi SMS : Configuration Twilio incomplète.',
                    'recipient' => $formattedRecipient,
                ];
            }

            $credentialPairs = [];
            if (!empty($apiKey) && !empty($apiSecret)) {
                $credentialPairs[] = [$apiKey, $apiSecret];
            }
            if (!empty($token)) {
                $credentialPairs[] = [$sid, $token];
            }
            if (empty($credentialPairs)) {
                $credentialPairs[] = [$sid, $token];
            }

            $lastErrorMessage = null;

            foreach ($credentialPairs as [$authUser, $authPass]) {
                if (!$authUser || !$authPass) continue;

                try {
                    $response = Http::asForm()
                        ->withBasicAuth($authUser, $authPass)
                        ->post("https://api.twilio.com/2010-04-01/Accounts/{$sid}/Messages.json", [
                            'To' => $formattedRecipient,
                            'From' => $from,
                            'Body' => $message,
                        ]);

                    if ($response->successful()) {
                        $twilioStatus = $response->json('status', 'queued');
                        $messageSid = $response->json('sid');

                        return [
                            'status' => $twilioStatus,
                            'provider_message_id' => $messageSid ?: ('SM' . strtoupper(substr(md5(uniqid()), 0, 16))),
                            'error_message' => null,
                            'provider' => 'twilio',
                            'message_text' => 'SMS transmis au fournisseur Twilio (Statut: ' . $twilioStatus . ').',
                            'recipient' => $formattedRecipient,
                        ];
                    }

                    $errorData = $response->json();
                    $rawError = $errorData['message'] ?? ("Code HTTP " . $response->status() . " du fournisseur SMS.");
                    $lastErrorMessage = $this->sanitizeError($rawError, $secretsToSanitize);
                } catch (\Throwable $e) {
                    $lastErrorMessage = $this->sanitizeError($e->getMessage(), $secretsToSanitize);
                }
            }

            return [
                'status' => 'failed',
                'provider_message_id' => null,
                'error_message' => $lastErrorMessage ?: 'Authentification Twilio rejetée.',
                'provider' => 'twilio',
                'message_text' => 'Échec d\'envoi SMS : ' . ($lastErrorMessage ?: 'Authentification rejetée.'),
                'recipient' => $formattedRecipient,
            ];
        }

        if (strtolower($provider) === 'africastalking') {
            $apiKey   = config('services.sms.at_api_key');
            $username = config('services.sms.at_username');
            $from     = config('services.sms.at_from');   // optional shortcode/alphanumeric

            if (!$apiKey || !$username) {
                return [
                    'status'             => 'failed',
                    'provider_message_id'=> null,
                    'error_message'      => 'Configuration Africa\'s Talking incomplète (AT_API_KEY, AT_USERNAME).',
                    'provider'           => 'africastalking',
                    'message_text'       => 'Échec d\'envoi SMS : Configuration Africa\'s Talking incomplète.',
                    'recipient'          => $formattedRecipient,
                ];
            }

            $isExplicitSandbox = strtolower($username) === 'sandbox';
            $endpoints = [];

            if ($isExplicitSandbox) {
                $endpoints[] = ['url' => 'https://api.sandbox.africastalking.com/version1/messaging', 'user' => 'sandbox'];
            } else {
                $endpoints[] = ['url' => 'https://api.africastalking.com/version1/messaging', 'user' => $username];
                if (str_starts_with($apiKey, 'atsk_')) {
                    $endpoints[] = ['url' => 'https://api.sandbox.africastalking.com/version1/messaging', 'user' => 'sandbox'];
                }
            }

            $secretsToSanitize = array_filter([$apiKey]);
            $lastRawError = null;

            foreach ($endpoints as $ep) {
                try {
                    $payload = [
                        'username' => $ep['user'],
                        'to'       => $formattedRecipient,
                        'message'  => $message,
                    ];
                    if ($from) {
                        $payload['from'] = $from;
                    }

                    $response = Http::asForm()
                        ->withHeaders([
                            'apiKey' => $apiKey,
                            'Accept' => 'application/json',
                        ])
                        ->post($ep['url'], $payload);

                    if (!$response->successful()) {
                        $lastRawError = $response->body() ?: ('Code HTTP ' . $response->status() . ' du fournisseur SMS.');
                        if (str_contains(strtolower($lastRawError), 'authentication is invalid') && count($endpoints) > 1) {
                            continue;
                        }
                        return [
                            'status'             => 'failed',
                            'provider_message_id'=> null,
                            'error_message'      => $this->sanitizeError($lastRawError, $secretsToSanitize),
                            'provider'           => 'africastalking',
                            'message_text'       => 'Échec d\'envoi SMS (Africa\'s Talking).',
                            'recipient'          => $formattedRecipient,
                        ];
                    }

                    // AT response: {"SMSMessageData":{"Message":"Sent to 1/1 Total Cost...","Recipients":[{"statusCode":101,"number":"+237...","status":"Success","messageId":"ATXid_xxx","cost":"..."}]}}
                    $recipients = $response->json('SMSMessageData.Recipients', []);
                    $first      = $recipients[0] ?? [];
                    $atStatus   = strtolower($first['status'] ?? 'unknown');
                    $statusCode = (int) ($first['statusCode'] ?? 0);
                    $messageId  = $first['messageId'] ?? null;

                    $isFailed = ($atStatus === 'failed' || $atStatus === 'rejected' || ($statusCode >= 400 && $statusCode != 0));

                    if ($isFailed || (empty($recipients) && str_contains(strtolower($response->json('SMSMessageData.Message', '')), 'error'))) {
                        $errMsg = $first['status'] ?? $first['errorMessage'] ?? $response->json('SMSMessageData.Message') ?? 'Africa\'s Talking a refusé le message.';
                        return [
                            'status'             => 'failed',
                            'provider_message_id'=> null,
                            'error_message'      => $this->sanitizeError($errMsg, $secretsToSanitize),
                            'provider'           => 'africastalking',
                            'message_text'       => 'Échec d\'envoi SMS : ' . $errMsg,
                            'recipient'          => $formattedRecipient,
                        ];
                    }

                    $internalStatus = match ($atStatus) {
                        'success', 'sent', 'processed'             => 'queued',
                        'deliveredtonetwork', 'deliveredtoterminal' => 'delivered',
                        'buffered'                                 => 'queued',
                        default                                    => 'queued',
                    };

                    return [
                        'status'             => $internalStatus,
                        'provider_message_id'=> $messageId ?: ('AT-' . strtoupper(substr(md5(uniqid()), 0, 12))),
                        'error_message'      => null,
                        'provider'           => 'africastalking',
                        'message_text'       => 'SMS transmis via Africa\'s Talking (Statut AT: ' . ($first['status'] ?? 'Success') . ').',
                        'recipient'          => $formattedRecipient,
                    ];

                } catch (Throwable $e) {
                    $lastRawError = $e->getMessage();
                }
            }

            return [
                'status'             => 'failed',
                'provider_message_id'=> null,
                'error_message'      => $this->sanitizeError($lastRawError, $secretsToSanitize),
                'provider'           => 'africastalking',
                'message_text'       => 'Échec d\'envoi SMS (Africa\'s Talking) : ' . ($lastRawError ?: 'Authentification rejetée.'),
                'recipient'          => $formattedRecipient,
            ];
        }

        return [
            'status'             => 'failed',
            'provider_message_id'=> null,
            'error_message'      => "Fournisseur SMS inconnu : {$provider}.",
            'provider'           => $provider,
            'message_text'       => "Fournisseur SMS non pris en charge : {$provider}.",
            'recipient'          => $formattedRecipient,
        ];
    }

    private function sanitizeError(?string $message, array $secrets): ?string
    {
        if (!$message) return null;
        foreach ($secrets as $secret) {
            if (is_string($secret) && strlen($secret) > 3) {
                $message = str_replace($secret, '***', $message);
            }
        }
        return $message;
    }
}

