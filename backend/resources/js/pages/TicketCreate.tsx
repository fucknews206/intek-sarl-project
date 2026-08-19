import React, { useState, useEffect } from 'react';
import { useNavigate as useNav } from 'react-router-dom';
import { 
    Plus, 
    Trash2, 
    AlertCircle, 
    Loader2, 
    FileText, 
    User, 
    Laptop,
    Check,
    Clock,
    History,
    Sparkles,
    ShieldCheck
} from 'lucide-react';
import api from '../lib/api';
import SignaturePad from '../components/SignaturePad';
import EquipmentHistoryModal from '../components/EquipmentHistoryModal';
import { announceEvent } from '../lib/notificationEngine';

interface DeviceItem {
    category: string;
    brand: string;
    product_type: string;
    serial_number: string;
    purchase_date: string;
    bl_number: string;
    defect_description: string;
}

export default function TicketCreate() {
    const navigate = useNav();
    const [loading, setLoading] = useState(false);
    const [brands, setBrands] = useState<any[]>([]);
    const [accessoriesList, setAccessoriesList] = useState<any[]>([]);
    
    // Form States
    const [clientType, setClientType] = useState<'particulier' | 'entreprise'>('particulier');
    const [clientName, setClientName] = useState('');
    const [phonePrimary, setPhonePrimary] = useState('');
    const [email, setEmail] = useState('');
    const [companyName, setCompanyName] = useState('');
    const [city, setCity] = useState<'Yaoundé' | 'Douala'>('Yaoundé');

    const [interventionType, setInterventionType] = useState<'Interne' | 'Externe'>('Interne');
    const [hasWarranty, setHasWarranty] = useState(false);
    const [priority, setPriority] = useState<'Faible' | 'Normale' | 'Haute'>('Normale');

    // Calculated SLA Return Date (Default 48h from now)
    const depositDate = new Date().toISOString().split('T')[0];
    const defaultEstimatedReturn = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().split('T')[0];
    const [estimatedReturnDate, setEstimatedReturnDate] = useState(defaultEstimatedReturn);

    const [devices, setDevices] = useState<DeviceItem[]>([
        {
            category: 'Imprimante',
            brand: '',
            product_type: '',
            serial_number: '',
            purchase_date: '',
            bl_number: '',
            defect_description: '',
        }
    ]);

    const [selectedAccessories, setSelectedAccessories] = useState<string[]>([]);
    const [noAccessories, setNoAccessories] = useState(false);
    const [customAccessory, setCustomAccessory] = useState('');

    const [clientSignature, setClientSignature] = useState<string | null>(null);
    const [adsSignature, setAdsSignature] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Modal state for serial history lookup
    const [historySerial, setHistorySerial] = useState<string | null>(null);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [brandsRes, accRes] = await Promise.all([
                    api.get('/brands'),
                    api.get('/accessories')
                ]);
                setBrands(brandsRes.data);
                setAccessoriesList(accRes.data);
            } catch (err) {
                console.error(err);
            }
        };
        fetchData();
    }, []);

    const addDevice = () => {
        setDevices([...devices, {
            category: 'Imprimante',
            brand: '',
            product_type: '',
            serial_number: '',
            purchase_date: '',
            bl_number: '',
            defect_description: '',
        }]);
    };

    const removeDevice = (index: number) => {
        if (devices.length > 1) {
            setDevices(devices.filter((_, idx) => idx !== index));
        }
    };

    const handleDeviceChange = (index: number, field: keyof DeviceItem, value: any) => {
        const updated = [...devices];
        updated[index] = { ...updated[index], [field]: value };
        setDevices(updated);
    };


    const handleAccessoryCheck = (name: string) => {
        if (selectedAccessories.includes(name)) {
            setSelectedAccessories(selectedAccessories.filter(a => a !== name));
        } else {
            setSelectedAccessories([...selectedAccessories, name]);
        }
        setNoAccessories(false);
    };

    const handleNoAccessoriesCheck = () => {
        setNoAccessories(!noAccessories);
        setSelectedAccessories([]);
    };

    const handleAddCustomAccessory = (e: React.FormEvent) => {
        e.preventDefault();
        if (customAccessory.trim() && !selectedAccessories.includes(customAccessory.trim())) {
            setSelectedAccessories([...selectedAccessories, customAccessory.trim()]);
            setNoAccessories(false);
            setCustomAccessory('');
        }
    };

    const handleOpenHistory = (serial: string) => {
        if (serial.trim()) {
            setHistorySerial(serial);
            setIsHistoryModalOpen(true);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        
        if (!clientName.trim() || !phonePrimary.trim()) {
            setError('Le nom du client et le téléphone principal sont obligatoires.');
            return;
        }

        for (let i = 0; i < devices.length; i++) {
            if (!devices[i].defect_description.trim()) {
                setError(`Veuillez renseigner le descriptif de panne pour l'appareil ${i + 1}.`);
                return;
            }
        }

        setLoading(true);

        try {
            const ticketData = {
                client: {
                    name: clientName,
                    phone_primary: phonePrimary,
                    email: email || null,
                    type: clientType,
                    company_name: clientType === 'entreprise' ? companyName : null,
                    city
                },
                intervention_type: interventionType,
                has_warranty: hasWarranty,
                priority,
                estimated_return_date: estimatedReturnDate,
                devices,
                accessories: selectedAccessories,
                client_signature: clientSignature,
                ads_signature: adsSignature
            };

            const res = await api.post('/tickets', ticketData);
            const createdTicket = res.data;

            // Voice announcement of ticket creation
            announceEvent(`Nouveau ticket numéro ${createdTicket.ticket_number || 'généré'} enregistré avec succès avec SLA de 48 heures.`, 'success');

            navigate(`/tickets/${createdTicket.id}`);
        } catch (err: any) {
            if (err.response && err.response.data && err.response.data.message) {
                setError(err.response.data.message);
            } else {
                setError('Une erreur est survenue lors de la création du ticket.');
            }
        } finally {
            setLoading(false);
        }
    };

    const categories = ['Imprimante', 'Régulateur de tension', 'Serveur', 'Unité centrale', 'Photocopieur', 'Scanner', 'Onduleur', 'Caméra de surveillance', 'Climatiseur', 'Groupe électrogène'];

    return (
        <form onSubmit={handleSubmit} className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-300 pb-16">
            {/* Header Banner */}
            <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white rounded-3xl p-8 shadow-xl relative overflow-hidden">
                <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-bold mb-3 backdrop-blur-md">
                        <Sparkles className="w-3.5 h-3.5" /> Fiche de Dépôt Client Intelligente & Déclenchement SLA 48H
                    </div>
                    <h2 className="text-3xl font-black tracking-tight">Nouveau Bon de Dépôt SAV</h2>
                    <p className="mt-2 text-amber-100 text-sm max-w-2xl">
                        Renseignez uniquement les coordonnées utiles et la panne signalée.
                        Le SLA de 48 heures démarre automatiquement dès la validation.
                    </p>
                </div>
            </div>

            {error && (
                <div className="flex items-center gap-3 p-4 text-sm text-red-600 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-2xl animate-shake">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {/* Section 1: Informations du Client */}
            <div className="bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-slate-800 rounded-3xl p-8 shadow-sm space-y-6">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600">
                        <User className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">1. Informations du Client</h3>
                        <p className="text-xs text-slate-400">Coordonnées utiles pour le suivi du dépôt.</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Type de Client</label>
                        <div className="flex gap-6 p-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="radio"
                                    name="clientType"
                                    checked={clientType === 'particulier'}
                                    onChange={() => setClientType('particulier')}
                                    className="accent-amber-600 w-4 h-4"
                                />
                                Particulier
                            </label>
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="radio"
                                    name="clientType"
                                    checked={clientType === 'entreprise'}
                                    onChange={() => setClientType('entreprise')}
                                    className="accent-amber-600 w-4 h-4"
                                />
                                Entreprise / Professionnel
                            </label>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ville de Dépôt</label>
                        <div className="flex gap-6 p-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="radio"
                                    name="city"
                                    checked={city === 'Yaoundé'}
                                    onChange={() => setCity('Yaoundé')}
                                    className="accent-amber-600 w-4 h-4"
                                />
                                Yaoundé (Siège)
                            </label>
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="radio"
                                    name="city"
                                    checked={city === 'Douala'}
                                    onChange={() => setCity('Douala')}
                                    className="accent-amber-600 w-4 h-4"
                                />
                                Douala (Agence)
                            </label>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Nom Complet du Client *</label>
                        <input
                            type="text"
                            value={clientName}
                            onChange={(e) => setClientName(e.target.value)}
                            required
                            placeholder="Ex: Jean-Marc Ondoa"
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-semibold"
                        />
                    </div>

                    {clientType === 'entreprise' && (
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Nom de l'Entreprise</label>
                            <input
                                type="text"
                                value={companyName}
                                onChange={(e) => setCompanyName(e.target.value)}
                                required
                                placeholder="Ex: InTek SARL"
                                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-semibold"
                            />
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Téléphone Principal *</label>
                        <input
                            type="tel"
                            value={phonePrimary}
                            onChange={(e) => setPhonePrimary(e.target.value)}
                            required
                            placeholder="Ex: +237 677 00 11 22"
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-mono"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Adresse E-mail</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Ex: client@entreprise.cm"
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm"
                        />
                    </div>

                </div>
            </div>

            {/* Section 2: Type d'Intervention & SLA */}
            <div className="bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-slate-800 rounded-3xl p-8 shadow-sm space-y-6">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600">
                        <Clock className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">2. Type d'Intervention & Échéance SLA</h3>
                        <p className="text-xs text-slate-400">Priorité et délais d'engagement de service.</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Lieu d'intervention</label>
                        <select
                            value={interventionType}
                            onChange={(e) => setInterventionType(e.target.value as 'Interne' | 'Externe')}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-semibold"
                        >
                            <option value="Interne">Interne (Atelier InTek)</option>
                            <option value="Externe">Externe (Intervention sur site)</option>
                        </select>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Priorité</label>
                        <select
                            value={priority}
                            onChange={(e) => setPriority(e.target.value as 'Faible' | 'Normale' | 'Haute')}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-bold"
                        >
                            <option value="Faible">Faible</option>
                            <option value="Normale">Normale</option>
                            <option value="Haute">Haute</option>
                        </select>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date estimée de restitution</label>
                        <input
                            type="date"
                            value={estimatedReturnDate}
                            onChange={(e) => setEstimatedReturnDate(e.target.value)}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-mono font-bold"
                        />
                    </div>

                    <div className="flex items-center h-full pt-4">
                        <label className="flex items-center gap-3 text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={hasWarranty}
                                onChange={(e) => setHasWarranty(e.target.checked)}
                                className="w-5 h-5 rounded text-amber-600 focus:ring-amber-500 border-slate-300 accent-amber-600"
                            />
                            Appareil Sous Garantie InTek
                        </label>
                    </div>
                </div>
            </div>

            {/* Section 3: Appareil(s) Déposé(s) */}
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600">
                            <Laptop className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">3. Informations Appareils</h3>
                            <p className="text-xs text-slate-400">Les informations minimales nécessaires au diagnostic.</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={addDevice}
                        className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
                    >
                        <Plus className="w-4 h-4" /> Ajouter un autre appareil
                    </button>
                </div>

                {devices.map((device, index) => (
                    <div key={index} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-sm space-y-6 relative">
                        {devices.length > 1 && (
                            <button
                                type="button"
                                onClick={() => removeDevice(index)}
                                className="absolute top-6 right-6 p-2 text-slate-400 hover:text-red-500 transition-colors"
                            >
                                <Trash2 className="w-5 h-5" />
                            </button>
                        )}

                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-black">
                                Appareil #{index + 1}
                            </span>

                            {device.serial_number && (
                                <button
                                    type="button"
                                    onClick={() => handleOpenHistory(device.serial_number)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 transition-colors"
                                >
                                    <History className="w-3.5 h-3.5" /> Voir l'historique de cet appareil ({device.serial_number})
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Catégorie</label>
                                <select
                                    value={device.category}
                                    onChange={(e) => handleDeviceChange(index, 'category', e.target.value)}
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-semibold"
                                >
                                    {categories.map((c) => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Marque</label>
                                <input
                                    type="text"
                                    value={device.brand}
                                    onChange={(e) => handleDeviceChange(index, 'brand', e.target.value)}
                                    placeholder="Ex: HP, Dell, Lenovo, Canon"
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-semibold"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Numéro de Série (S/N)</label>
                                <input
                                    type="text"
                                    value={device.serial_number}
                                    onChange={(e) => handleDeviceChange(index, 'serial_number', e.target.value)}
                                    placeholder="Ex: SN-987654321 (optionnel)"
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-mono font-bold"
                                />
                                <p className="text-[11px] text-slate-400">Laissez vide pour générer automatiquement un numéro GRID.</p>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date d'Achat</label>
                                <input
                                    type="date"
                                    value={device.purchase_date}
                                    onChange={(e) => handleDeviceChange(index, 'purchase_date', e.target.value)}
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-mono"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Bon de Livraison (BL)</label>
                                <input
                                    type="text"
                                    value={device.bl_number}
                                    onChange={(e) => handleDeviceChange(index, 'bl_number', e.target.value)}
                                    placeholder="Ex: BL-2026-88"
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm"
                                />
                            </div>

                            {/* Section Panne Approfondie */}
                            <div className="space-y-1.5 md:col-span-3">
                                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Description Détaillée de la Panne *</label>
                                <textarea
                                    value={device.defect_description}
                                    onChange={(e) => handleDeviceChange(index, 'defect_description', e.target.value)}
                                    required
                                    rows={3}
                                    placeholder="Expliquez en détail le problème rencontré par le client..."
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-sm font-normal"
                                />
                            </div>

                        </div>
                    </div>
                ))}
            </div>

            {/* Section 4: Accessoires Déposés */}
            <div className="bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-slate-800 rounded-3xl p-8 shadow-sm space-y-6">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">4. Accessoires Déposés</h3>
                    <p className="text-xs text-slate-400">Cochez les éléments remis par le client.</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={noAccessories}
                            onChange={handleNoAccessoriesCheck}
                            className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300 accent-amber-600"
                        />
                        Aucun Accessoire
                    </label>
                    {accessoriesList.map((acc) => (
                        <label key={acc.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={selectedAccessories.includes(acc.name)}
                                onChange={() => handleAccessoryCheck(acc.name)}
                                className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300 accent-amber-600"
                            />
                            {acc.name}
                        </label>
                    ))}
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex gap-3 max-w-md">
                    <input
                        type="text"
                        value={customAccessory}
                        onChange={(e) => setCustomAccessory(e.target.value)}
                        placeholder="Autre accessoire personnalisé..."
                        className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-amber-500 text-xs font-semibold"
                    />
                    <button
                        type="button"
                        onClick={handleAddCustomAccessory}
                        className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                    >
                        Ajouter
                    </button>
                </div>
            </div>

            {/* Section 5: Signatures Manuscrites */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <SignaturePad label="Signature du Client (Requis)" onChange={setClientSignature} />
                <SignaturePad label="Signature de l'Agent Accueil ADS" onChange={setAdsSignature} />
            </div>

            {/* Submit Action Buttons */}
            <div className="flex justify-end gap-4 pt-6">
                <button
                    type="button"
                    onClick={() => navigate('/tickets')}
                    className="px-6 py-3.5 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                    Annuler
                </button>
                <button
                    type="submit"
                    disabled={loading}
                    className="px-10 py-3.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black rounded-xl shadow-xl shadow-amber-500/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-75"
                >
                    {loading ? (
                        <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Génération du Ticket & Envoi SLA...
                        </>
                    ) : (
                        <>
                            <ShieldCheck className="w-5 h-5" /> Enregistrer le Dépôt & Lancer SLA 48h
                        </>
                    )}
                </button>
            </div>

            {/* History Modal */}
            <EquipmentHistoryModal
                isOpen={isHistoryModalOpen}
                serialNumber={historySerial || ''}
                onClose={() => setIsHistoryModalOpen(false)}
            />
        </form>
    );
}
