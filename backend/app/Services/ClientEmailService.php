<?php

namespace App\Services;

use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class ClientEmailService
{
    /**
     * @return array{
     *   status: string,
     *   provider_message_id: ?string,
     *   error_message: ?string,
     *   transport: string,
     *   message_text: string
     * }
     */
    public function send(string $recipient, string $subject, string $message): array
    {
        $defaultMailer = (string) config('mail.default', 'log');
        $fromAddress = config('mail.from.address');
        $fromName = config('mail.from.name');

        $password = config('mail.mailers.smtp.password');

        if (!filter_var($recipient, FILTER_VALIDATE_EMAIL)) {
            return [
                'status' => 'failed',
                'provider_message_id' => null,
                'error_message' => "Adresse email destinataire invalide ('{$recipient}').",
                'transport' => $defaultMailer,
                'message_text' => "Échec d'envoi : Adresse email invalide.",
            ];
        }

        if (in_array($defaultMailer, ['log', 'array'], true)) {
            try {
                Mail::raw($message, fn ($mail) => $mail->to($recipient)->subject($subject));
            } catch (\Throwable $e) {
                // Ignore log driver errors if any
            }

            return [
                'status' => 'simulation',
                'provider_message_id' => 'SIM-' . strtoupper(uniqid()),
                'error_message' => null,
                'transport' => $defaultMailer,
                'message_text' => 'Mode simulation — aucun email réel n\'a été envoyé.',
            ];
        }

        try {
            $sentMessage = Mail::raw($message, function ($mail) use ($recipient, $subject, $fromAddress, $fromName) {
                $mail->to($recipient)->subject($subject);
                if ($fromAddress) {
                    $mail->from($fromAddress, $fromName);
                }
            });

            $messageId = null;
            if ($sentMessage instanceof \Illuminate\Mail\SentMessage) {
                $messageId = $sentMessage->getMessageId();
            }

            return [
                'status' => 'accepted',
                'provider_message_id' => $messageId ?: ('MSG-' . strtoupper(uniqid())),
                'error_message' => null,
                'transport' => $defaultMailer,
                'message_text' => 'Accepté par le fournisseur.',
            ];
        } catch (TransportExceptionInterface $exception) {
            $err = $this->sanitizeError($exception->getMessage(), [$password]);
            return [
                'status' => 'failed',
                'provider_message_id' => null,
                'error_message' => $err,
                'transport' => $defaultMailer,
                'message_text' => 'Échec d\'envoi : ' . $err,
            ];
        } catch (\Throwable $exception) {
            $err = $this->sanitizeError($exception->getMessage(), [$password]);
            return [
                'status' => 'failed',
                'provider_message_id' => null,
                'error_message' => $err,
                'transport' => $defaultMailer,
                'message_text' => 'Échec d\'envoi : ' . $err,
            ];
        }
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

