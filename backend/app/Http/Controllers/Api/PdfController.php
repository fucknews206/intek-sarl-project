<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use Barryvdh\DomPDF\Facade\Pdf;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use chillerlan\QRCode\Output\QRGdImagePNG;

class PdfController extends Controller
{
    public function generate(Ticket $ticket)
    {
        $ticket->load(['client.company', 'devices', 'accessories', 'ads', 'assignments.technician.user']);

        // Generate QR Code as base64 data URI
        $options = new QROptions([
            'outputInterface' => QRGdImagePNG::class,
            'scale' => 5,
            'imageBase64' => true,
        ]);
        $qrCode = (new QRCode($options))->render($ticket->ticket_number);

        $pdf = Pdf::loadView('pdf.bon-depot', [
            'ticket' => $ticket,
            'qrCode' => $qrCode,
        ]);

        $pdf->setPaper('A4', 'portrait');

        return $pdf->download("bon-depot-{$ticket->ticket_number}.pdf");
    }
}
