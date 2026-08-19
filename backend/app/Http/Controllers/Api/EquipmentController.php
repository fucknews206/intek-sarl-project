<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Equipment;
use App\Models\EquipmentHistory;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use chillerlan\QRCode\Output\QRGdImagePNG;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class EquipmentController extends Controller
{
    public function index(Request $request)
    {
        $query = Equipment::with('client.company')->latest();
        if ($request->filled('search')) {
            $term = $request->search;
            $query->where(fn ($q) => $q->where('asset_code', 'like', "%{$term}%")
                ->orWhere('serial_number', 'like', "%{$term}%")->orWhere('brand', 'like', "%{$term}%")
                ->orWhereHas('client', fn ($client) => $client->where('name', 'like', "%{$term}%")));
        }
        foreach (['current_status', 'warranty_status', 'category'] as $filter) {
            if ($request->filled($filter)) $query->where($filter, $request->$filter);
        }
        return response()->json($query->paginate(20));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'client_id' => 'required|exists:clients,id', 'brand' => 'required|string|max:255', 'model' => 'nullable|string|max:255',
            'category' => 'required|string|max:255', 'serial_number' => 'nullable|string|max:255', 'barcode' => 'nullable|string|max:255|unique:equipments,barcode',
            'purchase_date' => 'nullable|date', 'warranty_end_date' => 'nullable|date', 'location' => 'nullable|string|max:255',
            'current_status' => 'nullable|in:En service,En réparation,Transféré,Restitué,Mis au rebut',
        ]);
        $equipment = DB::transaction(function () use ($data, $request) {
            $data['asset_code'] = 'EQP-'.now()->format('Ym').'-'.str_pad((string) ((Equipment::max('id') ?? 0) + 1), 5, '0', STR_PAD_LEFT);
            $data['qr_token'] = (string) Str::uuid();
            $data['warranty_status'] = ! empty($data['warranty_end_date']) && now()->lte($data['warranty_end_date']) ? 'Sous garantie' : 'Hors garantie';
            $data['created_by'] = $request->user()->id;
            $equipment = Equipment::create($data);
            EquipmentHistory::create(['equipment_id' => $equipment->id, 'event' => 'Enregistré', 'description' => 'Équipement enregistré dans le parc.', 'performed_by' => $request->user()->id]);
            return $equipment;
        });
        ActivityLog::create(['user_id' => $request->user()->id, 'action' => 'Création équipement', 'description' => "Équipement {$equipment->asset_code} enregistré.", 'ip_address' => $request->ip(), 'user_agent' => $request->userAgent()]);
        return response()->json($equipment->load('client.company'), 201);
    }

    public function show(Equipment $equipment) { return response()->json($equipment->load(['client.company', 'creator', 'history.performer'])); }

    public function qr(Equipment $equipment)
    {
        $url = url('/equipments/'.$equipment->id);
        $qr = (new QRCode(new QROptions(['outputInterface' => QRGdImagePNG::class, 'scale' => 6, 'imageBase64' => true])))->render($url);
        return response()->json(['url' => $url, 'qr_code' => $qr]);
    }

    public function lookupBySerial($serial)
    {
        $devices = \App\Models\TicketDevice::with([
            'ticket.client',
            'ticket.assignments.technician.user',
            'ticket.comments.user'
        ])
        ->where('serial_number', 'like', "%{$serial}%")
        ->latest()
        ->get();

        $history = $devices->map(function ($d) {
            $t = $d->ticket;
            $tech = $t?->assignments?->first()?->technician?->user?->name ?? 'Non assigné';
            return [
                'device_id' => $d->id,
                'category' => $d->category,
                'brand' => $d->brand,
                'model' => $d->model,
                'serial_number' => $d->serial_number,
                'defect_description' => $d->defect_description,
                'visual_state' => $d->visual_state,
                'ticket_id' => $t?->id,
                'ticket_number' => $t?->ticket_number,
                'deposit_date' => $t?->deposit_date,
                'current_status' => $t?->current_status,
                'client_name' => $t?->client?->name,
                'technician_name' => $tech,
                'comments' => $t?->comments->map(fn($c) => [
                    'author' => $c->user?->name,
                    'content' => $c->content,
                    'type' => $c->type,
                    'date' => $c->created_at->format('d/m/Y H:i')
                ]) ?? []
            ];
        });

        return response()->json([
            'serial' => $serial,
            'total_repairs' => $history->count(),
            'history' => $history
        ]);
    }
}
