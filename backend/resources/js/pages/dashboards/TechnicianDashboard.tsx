import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
    Wrench, 
    Play, 
    CheckCircle2, 
    PauseCircle, 
    Clock, 
    FileText, 
    History, 
    AlertCircle, 
    Search,
    User,
    Laptop,
    Sparkles,
    ShieldAlert
} from 'lucide-react';
import api from '../../lib/api';
import SlaCountdown from '../../components/SlaCountdown';
import EquipmentHistoryModal from '../../components/EquipmentHistoryModal';
import { announceEvent } from '../../lib/notificationEngine';
import { getStoredUser } from '../../lib/api';

export default function TechnicianDashboard() {
    const [tickets, setTickets] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'current' | 'history'>('current');
    const [selectedSerial, setSelectedSerial] = useState<string | null>(null);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);

    // Modal state for Technical Diagnostic Report
    const [reportingTicket, setReportingTicket] = useState<any | null>(null);
    const [reportContent, setReportContent] = useState('');
    const [reportType, setReportType] = useState<'diagnostic' | 'technical_report'>('diagnostic');
    const [isSubmittingReport, setIsSubmittingReport] = useState(false);

    useEffect(() => {
        loadTechnicianData(true);
        const syncDashboard = () => loadTechnicianData(false);
        window.addEventListener('grid:ticket-updated', syncDashboard);
        return () => window.removeEventListener('grid:ticket-updated', syncDashboard);
    }, []);

    const loadTechnicianData = async (showLoading = false) => {
        if (showLoading) setLoading(true);
        try {
            const res = await api.get('/tickets');
            setTickets(res.data.data || res.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            if (showLoading) setLoading(false);
        }
    };

    const handleUpdateStatus = async (ticketId: number, newStatus: string, ticketNum: string) => {
        try {
            await api.post(`/tickets/${ticketId}/workflow/advance`, { status: newStatus });
            announceEvent(`Statut du ticket ${ticketNum} mis à jour : ${newStatus}.`, 'info');
            loadTechnicianData();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Erreur lors du changement de statut');
        }
    };

    const handleOpenReportModal = (ticket: any) => {
        setReportingTicket(ticket);
        setReportContent('');
        setReportType('diagnostic');
    };

    const handleSubmitReport = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reportingTicket || !reportContent.trim()) return;

        setIsSubmittingReport(true);
        try {
            await api.post(`/tickets/${reportingTicket.id}/comments`, {
                content: reportContent,
                type: reportType,
                is_internal: true
            });

            announceEvent(`Rapport technique enregistré pour le ticket ${reportingTicket.ticket_number}.`, 'success');
            setReportingTicket(null);
            loadTechnicianData();
        } catch (e: any) {
            alert(e.response?.data?.message || 'Erreur lors de la sauvegarde du rapport');
        } finally {
            setIsSubmittingReport(false);
        }
    };

    const handleOpenHistory = (serial: string) => {
        if (serial) {
            setSelectedSerial(serial);
            setIsHistoryOpen(true);
        }
    };

    const assignedTickets = tickets.filter(t => t.current_status !== 'FERMÉ');
    const completedToday = tickets.filter(t => t.current_status === 'RÉSOLU' || t.current_status === 'FERMÉ').length;
    const technicianName = getStoredUser()?.name || 'technicien';

    const workReminderMessage = () => {
        const ticketNumbers = assignedTickets.slice(0, 3).map(ticket => ticket.ticket_number).join(', ');
        const suffix = assignedTickets.length > 3 ? `, et ${assignedTickets.length - 3} autre(s)` : '';
        return `${technicianName}, vous avez du travail à effectuer. Le${assignedTickets.length > 1 ? 's' : ''} ticket${assignedTickets.length > 1 ? 's' : ''} numéro ${ticketNumbers}${suffix} ${assignedTickets.length > 1 ? 'sont' : 'est'} en attente de traitement.`;
    };

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-400"></div>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            {/* Workshop Banner Header */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-blue-950 to-cyan-900 border border-cyan-700/50 p-8 text-white shadow-2xl">
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-xs font-bold text-cyan-200 mb-3 backdrop-blur-md">
                            <Wrench className="w-3.5 h-3.5 text-cyan-300" /> Établi Atelier Technicien — Thème GRID
                        </div>
                        <h2 className="text-3xl font-black tracking-tight">Console de Réparation & Diagnostics</h2>
                        <p className="mt-2 text-cyan-100/80 text-sm max-w-xl">
                            Consultez vos travaux en cours, respectez les délais d'intervention SLA et mettez à jour les diagnostics matériels en temps réel.
                        </p>
                    </div>

                    <div className="flex items-center gap-4 bg-slate-900/80 p-4 rounded-2xl border border-cyan-500/30">
                        <div className="p-3 bg-cyan-500/20 text-cyan-300 rounded-xl">
                            <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div>
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Réparations Réussies Aujourd'hui</span>
                            <span className="text-2xl font-black text-cyan-300">{completedToday} appareil(s)</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Sub Nav Tabs */}
            <div className="flex border-b border-slate-800 gap-6 text-sm font-bold">
                <button
                    onClick={() => setActiveTab('current')}
                    className={`pb-3 transition-colors flex items-center gap-2 ${activeTab === 'current' ? 'border-b-2 border-cyan-400 text-cyan-300' : 'text-slate-400 hover:text-slate-200'}`}
                >
                    <Wrench className="w-4 h-4" /> Interventions en Cours ({assignedTickets.length})
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    className={`pb-3 transition-colors flex items-center gap-2 ${activeTab === 'history' ? 'border-b-2 border-cyan-400 text-cyan-300' : 'text-slate-400 hover:text-slate-200'}`}
                >
                    <History className="w-4 h-4" /> Mon Historique de Réparations ({tickets.length - assignedTickets.length})
                </button>
            </div>

            {/* Current Active Interventions Grid */}
            {activeTab === 'current' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {assignedTickets.map((tkt) => {
                        const device = tkt.devices?.[0];
                        return (
                            <div
                                key={tkt.id}
                                className="bg-slate-900 border border-slate-800 hover:border-emerald-500/50 rounded-3xl p-6 shadow-xl space-y-5 transition-all relative overflow-hidden"
                            >
                                {/* Ticket Status & SLA Timer Bar */}
                                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono font-black text-amber-400 text-base">
                                            {tkt.ticket_number}
                                        </span>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-emerald-400 border border-emerald-500/30">
                                            {tkt.current_status}
                                        </span>
                                    </div>
                                    <SlaCountdown depositDate={tkt.deposit_date} slaHours={48} />
                                </div>

                                {/* Client & Device Info */}
                                <div className="space-y-2 text-xs">
                                    <div className="flex justify-between text-slate-300">
                                        <span className="text-slate-400 font-semibold">Client :</span>
                                        <span className="font-bold text-white">{tkt.client?.name} ({tkt.client?.phone_primary})</span>
                                    </div>
                                    {device && (
                                        <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
                                            <div className="flex justify-between items-center">
                                                <span className="text-emerald-400 font-bold flex items-center gap-1">
                                                    <Laptop className="w-3.5 h-3.5" /> {device.category} {device.brand} {device.model}
                                                </span>
                                                {device.serial_number && (
                                                    <button
                                                        onClick={() => handleOpenHistory(device.serial_number)}
                                                        className="text-[10px] font-bold text-amber-400 hover:underline flex items-center gap-1"
                                                    >
                                                        <History className="w-3 h-3" /> Historique ({device.serial_number})
                                                    </button>
                                                )}
                                            </div>
                                            <p className="text-slate-300 italic text-[11px]">
                                                <strong>Panne :</strong> {device.defect_description}
                                            </p>
                                        </div>
                                    )}
                                </div>

                                {/* Action Buttons Grid */}
                                <div className="pt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    {tkt.current_status === 'Nouveau' && (
                                        <button
                                            onClick={() => handleUpdateStatus(tkt.id, 'Diagnostic en cours', tkt.ticket_number)}
                                            className="px-3 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <Play className="w-3.5 h-3.5" /> Démarrer Diagnostic
                                        </button>
                                    )}

                                    {tkt.current_status === 'Diagnostic en cours' && (
                                        <button
                                            onClick={() => handleUpdateStatus(tkt.id, 'En cours de réparation', tkt.ticket_number)}
                                            className="px-3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <Wrench className="w-3.5 h-3.5" /> Lancer Réparation
                                        </button>
                                    )}

                                    {tkt.current_status === 'En cours de réparation' && (
                                        <button
                                            onClick={() => handleUpdateStatus(tkt.id, 'Réparation terminée', tkt.ticket_number)}
                                            className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Valider Réparation
                                        </button>
                                    )}

                                    <button
                                        onClick={() => handleOpenReportModal(tkt)}
                                        className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                        <FileText className="w-3.5 h-3.5 text-amber-400" /> Ajouter Rapport
                                    </button>

                                    <Link
                                        to={`/tickets/${tkt.id}`}
                                        className="px-3 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold flex items-center justify-center gap-1 transition-colors"
                                    >
                                        Voir Fiche
                                    </Link>
                                </div>
                            </div>
                        );
                    })}

                    {assignedTickets.length === 0 && (
                        <div className="col-span-2 py-16 text-center text-slate-500 bg-slate-900 border border-slate-800 rounded-3xl space-y-3">
                            <CheckCircle2 className="w-12 h-12 text-emerald-500/50 mx-auto" />
                            <p className="text-base font-bold text-slate-300">Aucune intervention en attente sur votre établi !</p>
                            <p className="text-xs text-slate-500">Toutes vos pannes assignées ont été traitées.</p>
                        </div>
                    )}
                </div>
            )}

            {/* Diagnostic Report Modal */}
            {reportingTicket && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
                    <form onSubmit={handleSubmitReport} className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 text-white">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                            <h3 className="text-lg font-bold text-emerald-400 flex items-center gap-2">
                                <FileText className="w-5 h-5" /> Rapport Technique — Ticket {reportingTicket.ticket_number}
                            </h3>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Type de Compte Rendu</label>
                            <select
                                value={reportType}
                                onChange={(e) => setReportType(e.target.value as any)}
                                className="w-full px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-950 text-xs font-bold text-slate-200"
                            >
                                <option value="diagnostic">Rapport de Diagnostic Initial</option>
                                <option value="technical_report">Compte Rendu d'Intervention & Pièces Remplacées</option>
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Contenu du rapport *</label>
                            <textarea
                                value={reportContent}
                                onChange={(e) => setReportContent(e.target.value)}
                                required
                                rows={5}
                                placeholder="Indiquez les constatations techniques, tests effectués, composants défectueux et pièces remplacées..."
                                className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-950 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                            />
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setReportingTicket(null)}
                                className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 font-bold text-xs hover:bg-slate-800"
                            >
                                Annuler
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmittingReport}
                                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-bold text-xs text-white transition-colors"
                            >
                                {isSubmittingReport ? 'Enregistrement...' : 'Enregistrer le Rapport'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Equipment History Modal */}
            <EquipmentHistoryModal
                isOpen={isHistoryOpen}
                serialNumber={selectedSerial || ''}
                onClose={() => setIsHistoryOpen(false)}
            />
        </div>
    );
}
