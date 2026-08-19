<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <title>Bon de Dépôt - {{ $ticket->ticket_number }}</title>
    <style>
        body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            color: #333;
            font-size: 12px;
            line-height: 1.4;
            margin: 0;
            padding: 0;
        }
        .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
        }
        .logo {
            font-size: 24px;
            font-weight: bold;
            color: #f53003;
        }
        .company-info {
            font-size: 10px;
            color: #666;
        }
        .ticket-title {
            text-align: right;
            font-size: 18px;
            font-weight: bold;
        }
        .qr-code {
            text-align: right;
        }
        .section-title {
            background-color: #f5f5f5;
            padding: 5px 10px;
            font-weight: bold;
            font-size: 13px;
            border-left: 3px solid #f53003;
            margin-top: 15px;
            margin-bottom: 10px;
        }
        .info-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
        }
        .info-table td {
            padding: 4px 8px;
            vertical-align: top;
        }
        .info-label {
            font-weight: bold;
            color: #666;
            width: 30%;
        }
        .info-value {
            width: 70%;
        }
        .device-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
        }
        .device-table th {
            background-color: #eaeaea;
            padding: 6px 10px;
            text-align: left;
            font-weight: bold;
            border-bottom: 1px solid #ddd;
        }
        .device-table td {
            padding: 6px 10px;
            border-bottom: 1px solid #eee;
            vertical-align: top;
        }
        .terms {
            font-size: 8px;
            color: #777;
            margin-top: 30px;
            border-top: 1px solid #ddd;
            padding-top: 10px;
            text-align: justify;
        }
    </style>
</head>
<body>

    <table class="header-table">
        <tr>
            <td style="width: 50%;">
                <div class="logo">GRID</div>
                <div class="company-info">
                    <strong>GRID S.A.R.L.</strong><br>
                    Yaoundé - Douala, Cameroun<br>
                    Téléphone : +237 600 00 00 00<br>
                    Email : contact@intek-sav.com
                </div>
            </td>
            <td style="width: 50%; text-align: right;">
                <div class="qr-code">
                    <img src="{{ $qrCode }}" alt="QR Code" style="width: 80px; height: 80px;" />
                </div>
                <div class="ticket-title">
                    BON DE DÉPÔT<br>
                    <span style="font-size: 14px; color: #666;">{{ $ticket->ticket_number }}</span>
                </div>
                <div style="font-size: 11px; margin-top: 5px;">
                    Date : {{ $ticket->deposit_date->format('d/m/Y H:i') }}
                </div>
            </td>
        </tr>
    </table>

    <div class="section-title">Informations Client</div>
    <table class="info-table">
        <tr>
            <td class="info-label">Nom du client :</td>
            <td class="info-value">{{ $ticket->client->name }}</td>
        </tr>
        <tr>
            <td class="info-label">Téléphone :</td>
            <td class="info-value">{{ $ticket->client->phone_primary }} @if($ticket->client->phone_secondary) / {{ $ticket->client->phone_secondary }} @endif</td>
        </tr>
        @if($ticket->client->email)
        <tr>
            <td class="info-label">Email :</td>
            <td class="info-value">{{ $ticket->client->email }}</td>
        </tr>
        @endif
        @if($ticket->client->company)
        <tr>
            <td class="info-label">Entreprise :</td>
            <td class="info-value">{{ $ticket->client->company->name }}</td>
        </tr>
        @endif
        <tr>
            <td class="info-label">Adresse / Ville :</td>
            <td class="info-value">{{ $ticket->client->address ?? 'N/A' }} ({{ $ticket->client->city }})</td>
        </tr>
    </table>

    <div class="section-title">Appareil(s) Déposé(s)</div>
    <table class="device-table">
        <thead>
            <tr>
                <th style="width: 30%;">Appareil</th>
                <th style="width: 25%;">Numéro de Série</th>
                <th style="width: 45%;">Description du Problème</th>
            </tr>
        </thead>
        <tbody>
            @foreach($ticket->devices as $device)
            <tr>
                <td>
                    <strong>{{ $device->category }}</strong><br>
                    {{ $device->brand }} {{ $device->model }}
                    @if($device->product_type) <br><small>Type: {{ $device->product_type }}</small> @endif
                    @if($device->visual_state) <br><small>État visuel: {{ $device->visual_state }}</small> @endif
                </td>
                <td>{{ $device->serial_number ?? 'N/A' }}</td>
                <td>{{ $device->defect_description }}</td>
            </tr>
            @endforeach
        </tbody>
    </table>

    @if($ticket->accessories->count() > 0)
    <div class="section-title">Accessoires Déposés</div>
    <div style="padding: 0 10px; margin-bottom: 15px;">
        @foreach($ticket->accessories as $accessory)
            <span style="display: inline-block; background: #f0f0f0; border: 1px solid #ddd; padding: 2px 8px; border-radius: 3px; font-size: 11px; margin-right: 5px; margin-bottom: 5px;">
                {{ $accessory->accessory_name }}
            </span>
        @endforeach
    </div>
    @endif

    <div class="section-title">Détails Dépôt</div>
    <table class="info-table">
        <tr>
            <td class="info-label">Type d'intervention :</td>
            <td class="info-value">{{ $ticket->intervention_type }}</td>
        </tr>
        <tr>
            <td class="info-label">Priorité :</td>
            <td class="info-value"><strong>{{ $ticket->priority }}</strong></td>
        </tr>
        <tr>
            <td class="info-label">Sous Garantie :</td>
            <td class="info-value">{{ $ticket->has_warranty ? 'Oui' : 'Non' }}</td>
        </tr>
        <tr>
            <td class="info-label">Enregistré par :</td>
            <td class="info-value">{{ $ticket->ads->name }}</td>
        </tr>
    </table>

    <div class="terms">
        <strong>Conditions Générales de Dépôt :</strong><br>
        1. InTek n'est pas responsable des pertes de données sur les appareils déposés. Le client s'engage à effectuer des sauvegardes de ses données avant tout dépôt.<br>
        2. Les devis non acceptés après 30 jours peuvent entraîner des frais de stockage de 500 FCFA/jour.<br>
        3. Tout appareil non retiré dans un délai de 6 mois après notification de mise à disposition sera considéré comme abandonné et pourra être vendu ou détruit pour couvrir les frais de diagnostic/réparation engagés.
    </div>

</body>
</html>
