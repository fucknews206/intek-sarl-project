import React, { useState, useEffect } from 'react';
import { History, Wrench, Search, Calendar, User, Clock, CheckCircle2, FileText, X, AlertCircle } from 'lucide-react';
import api from '../lib/api';

interface EquipmentHistoryModalProps {
    serialNumber?: string;
    isOpen: boolean;
    onClose: () => void;
}

export default function EquipmentHistoryModal({ serialNumber = '', isOpen, onClose }: EquipmentHistoryModalProps) {
    const [querySerial, setQuerySerial] = useState(serialNumber);
    const [historyData, setHistoryData] = useState<any | null>(null);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);

    useEffect(() => {
        if (serialNumber) {
            setQuerySerial(serialNumber);
            fetchHistory(serialNumber);
        }
    }, [serialNumber]);

    const fetchHistory = async (sn: string) => {
        if (!sn.trim()) return;
        setLoading(true);
        setSearched(true);
        try {
            const res = await api.get(`/equipments/serial/${encodeURIComponent(sn.trim())}`);
            setHistoryData(res.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        fetchHistory(querySerial);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-white">
                {/* Header */}
                <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            <History className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-white">Historique d'Interventions Matériel</h3>
                            <p className="text-xs text-slate-400">Traçabilité complète des pannes et réparations antérieures par N° de série.</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Search Bar */}
                <div className="p-6 border-b border-slate-800/80 bg-slate-900/50">
                    <form onSubmit={handleSearchSubmit} className="flex gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-4 top-3.5 w-4 h-4 text-amber-400" />
                            <input
                                type="text"
                                value={querySerial}
                                onChange={(e) => setQuerySerial(e.target.value)}
                                placeholder="Entrer le numéro de série de l'appareil (ex: SN12345)..."
                                className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-700 bg-slate-950 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="px-5 py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition-colors shrink-0"
                        >
                            {loading ? 'Recherche...' : 'Rechercher'}
                        </button>
                    </form>
                </div>

                {/* Content Body */}
                <div className="p-6 overflow-y-auto flex-1 space-y-6">
                    {loading && (
                        <div className="py-12 text-center text-slate-400 space-y-2">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500 mx-auto" />
                            <p className="text-xs">Chargement du journal matériel...</p>
                        </div>
                    )}

                    {!loading && historyData && historyData.history?.length > 0 && (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-800">
                                <span>Numéro de série : <strong className="font-mono text-amber-300">{historyData.serial}</strong></span>
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold text-[11px]">
                                    {historyData.total_repairs} intervention(s) répertoriée(s)
                                </span>
                            </div>

                            <div className="space-y-4">
                                {historyData.history.map((item: any, idx: number) => (
                                    <div
                                        key={idx}
                                        className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3 relative overflow-hidden"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono font-black text-amber-400 text-sm">
                                                    {item.ticket_number}
                                                </span>
                                                <span className="text-xs text-slate-400">— Client : <strong>{item.client_name}</strong></span>
                                            </div>
                                            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-slate-800 text-slate-300">
                                                {item.current_status}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                            <div>
                                                <span className="text-slate-400 font-semibold block mb-1">Matériel :</span>
                                                <p className="text-slate-200 font-bold">{item.category} {item.brand} {item.model}</p>
                                            </div>
                                            <div>
                                                <span className="text-slate-400 font-semibold block mb-1">Technicien en charge :</span>
                                                <p className="text-emerald-400 font-bold flex items-center gap-1">
                                                    <User className="w-3.5 h-3.5" /> {item.technician_name}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800/60 text-xs">
                                            <span className="text-slate-400 font-semibold block mb-1">Description de la panne :</span>
                                            <p className="text-slate-300 italic">{item.defect_description || 'Aucune description'}</p>
                                            {item.visual_state && (
                                                <p className="text-[11px] text-amber-400/90 mt-1">
                                                    <strong>État visuel à la réception :</strong> {item.visual_state}
                                                </p>
                                            )}
                                        </div>

                                        {/* Diagnostics & Comments Trail */}
                                        {item.comments && item.comments.length > 0 && (
                                            <div className="space-y-2 pt-2 border-t border-slate-800/60">
                                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                                    Rapports techniques & Pièces remplacées :
                                                </span>
                                                <div className="space-y-1.5">
                                                    {item.comments.map((c: any, cIdx: number) => (
                                                        <div key={cIdx} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs flex justify-between gap-3">
                                                            <div>
                                                                <span className="font-bold text-amber-300">{c.author} : </span>
                                                                <span className="text-slate-200">{c.content}</span>
                                                            </div>
                                                            <span className="text-[10px] text-slate-500 shrink-0">{c.date}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {!loading && searched && historyData?.history?.length === 0 && (
                        <div className="py-12 text-center text-slate-400 space-y-3">
                            <AlertCircle className="w-10 h-10 text-amber-500/50 mx-auto" />
                            <p className="text-sm font-semibold">Aucune réparation antérieure enregistrée pour cet appareil.</p>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                                Il s'agit probablement de la première prise en charge de cet équipement par l'atelier InTek.
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-slate-800 flex justify-end bg-slate-950/50">
                    <button
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors"
                    >
                        Fermer
                    </button>
                </div>
            </div>
        </div>
    );
}
