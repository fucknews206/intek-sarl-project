import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
    PlusCircle, 
    Search, 
    Printer, 
    Send, 
    CheckCircle2, 
    Clock, 
    FileText, 
    UserCheck, 
    PhoneCall, 
    QrCode, 
    AlertCircle,
    ArrowRight,
    Sparkles,
    ShieldCheck
} from 'lucide-react';
import api from '../../lib/api';
import SlaCountdown from '../../components/SlaCountdown';

interface ADSDashboardData {
    stats: {
        nouveaux: number;
        en_attente: number;
        fermes: number;
        total: number;
        ready_for_pickup?: number;
    };
    recent_tickets: any[];
    ready_for_pickup?: any[];
}

export default function ADSDashboard() {
    const navigate = useNavigate();
    const [data, setData] = useState<ADSDashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [notifyingTicket, setNotifyingTicket] = useState<any | null>(null);
    const [notificationSuccess, setNotificationSuccess] = useState('');
    const [isSending, setIsSending] = useState(false);

    const loadDashboard = async () => {
        try {
            const res = await api.get('/dashboard');
            setData(res.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDashboard();
        const syncDashboard = () => loadDashboard();
        window.addEventListener('grid:ticket-updated', syncDashboard);
        return () => window.removeEventListener('grid:ticket-updated', syncDashboard);
    }, []);

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            navigate(`/tickets?search=${encodeURIComponent(searchQuery.trim())}`);
        }
    };

    const handleSendNotification = async (ticket: any, channel: 'email' | 'sms') => {
        setIsSending(true);
        try {
            await api.post(`/tickets/${ticket.id}/notify-client`, { channel });
            setNotificationSuccess(`Notification envoyée au client par ${channel.toUpperCase()}`);
            setNotifyingTicket(null);
            await loadDashboard();
            setTimeout(() => setNotificationSuccess(''), 4000);
        } catch (err: any) {
            alert(err.response?.data?.message || 'Erreur lors de l’envoi de la notification');
        } finally {
            setIsSending(false);
        }
    };

    const handleCloseTicket = async (ticket: any) => {
        if (!window.confirm(`Confirmer la récupération et fermer le ticket ${ticket.ticket_number} ?`)) return;
        setIsSending(true);
        try {
            await api.put(`/tickets/${ticket.id}/status`, {
                status: 'FERMÉ',
                comment: 'Clôture par ADS après information du client.',
            });
            setNotificationSuccess(`Ticket ${ticket.ticket_number} fermé avec succès.`);
            await loadDashboard();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Impossible de fermer ce ticket.');
        } finally {
            setIsSending(false);
        }
    };

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500"></div>
            </div>
        );
    }

    const readyTickets = data?.ready_for_pickup || [];

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            {/* Header Identity Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-950 via-blue-700 to-cyan-600 p-8 text-white shadow-lg shadow-blue-950/40">
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-semibold backdrop-blur-md mb-3">
                            <Sparkles className="w-3.5 h-3.5" /> Espace Accueil Client & Réception SAV
                        </div>
                        <h2 className="text-3xl font-extrabold tracking-tight">Bonjour Agent ADS</h2>
                        <p className="mt-2 text-blue-100 text-sm max-w-xl">
                            Gérez la réception des équipements, enregistrez rapidement les dépôts clients et éditez vos Bons de Dépôt sécurisés avec QR Code.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Link
                            to="/tickets/create"
                            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-blue-700 font-bold text-sm shadow-md hover:bg-blue-50 transition-all hover:scale-105"
                        >
                            <PlusCircle className="w-5 h-5 text-blue-600" />
                            Nouveau Dépôt Client
                        </Link>
                    </div>
                </div>
                {/* Background Pattern */}
                <div className="absolute -right-10 -bottom-10 opacity-15 pointer-events-none">
                    <QrCode className="w-72 h-72 text-white" />
                </div>
            </div>

            {/* Quick Search & Notification Toast */}
            {notificationSuccess && (
                <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-3 animate-in fade-in">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-sm">{notificationSuccess}</span>
                </div>
            )}

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-blue-200/60 dark:border-slate-800 shadow-sm">
                <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-4">
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-3.5 w-5 h-5 text-blue-500" />
                        <input
                            type="text"
                            placeholder="Rechercher par N° ticket, N° dépôt, nom du client, téléphone ou N° de série..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-12 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <button
                        type="submit"
                        className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
                    >
                        <Search className="w-4 h-4" /> Rechercher
                    </button>
                </form>
            </div>

            {/* Stats Overview Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Nouveaux Dépôts</p>
                        <h3 className="text-3xl font-extrabold text-amber-600 mt-2">{data?.stats.nouveaux || 0}</h3>
                    </div>
                    <div className="p-3 bg-amber-500/10 text-amber-600 rounded-2xl">
                        <FileText className="w-6 h-6" />
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Prêts à Restituer</p>
                        <h3 className="text-3xl font-extrabold text-emerald-600 mt-2">{readyTickets.length}</h3>
                    </div>
                    <div className="p-3 bg-emerald-500/10 text-emerald-600 rounded-2xl">
                        <CheckCircle2 className="w-6 h-6" />
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">En Attente Accord Client</p>
                        <h3 className="text-3xl font-extrabold text-orange-600 mt-2">{data?.stats.en_attente || 0}</h3>
                    </div>
                    <div className="p-3 bg-orange-500/10 text-orange-600 rounded-2xl">
                        <Clock className="w-6 h-6" />
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Tickets Restitués</p>
                        <h3 className="text-3xl font-extrabold text-indigo-600 mt-2">{data?.stats.fermes || 0}</h3>
                    </div>
                    <div className="p-3 bg-indigo-500/10 text-indigo-600 rounded-2xl">
                        <UserCheck className="w-6 h-6" />
                    </div>
                </div>
            </div>

            {/* Appareils Réparés / En attente de retrait client */}
            <div className="bg-white dark:bg-slate-900 border border-amber-200/50 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            Appareils Réparés Prêts pour Livraison Client
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">Prévenez les clients dès la validation de la réparation.</p>
                    </div>
                    <Link to="/tickets?status=RÉSOLU" className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1">
                        Voir tout <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                                <th className="pb-3">N° Dépôt / Ticket</th>
                                <th className="pb-3">Client</th>
                                <th className="pb-3">Téléphone</th>
                                <th className="pb-3">Statut</th>
                                <th className="pb-3 text-right">Actions Réception</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                            {readyTickets.map((tkt) => (
                                <tr key={tkt.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/40 transition-colors">
                                    <td className="py-4 font-bold text-slate-800 dark:text-slate-200">
                                        <Link to={`/tickets/${tkt.id}`} className="hover:text-amber-600">
                                            {tkt.ticket_number}
                                        </Link>
                                    </td>
                                    <td className="py-4 font-medium text-slate-800 dark:text-slate-200">{tkt.client?.name}</td>
                                    <td className="py-4 text-slate-500 font-mono text-xs">{tkt.client?.phone_primary}</td>
                                    <td className="py-4">
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400">
                                            {tkt.current_status}
                                        </span>
                                    </td>
                                    <td className="py-4 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <a
                                                href={`/api/tickets/${tkt.id}/pdf`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100 hover:text-amber-700 transition-colors"
                                                title="Imprimer Bon de Dépôt PDF"
                                            >
                                                <Printer className="w-4 h-4" />
                                            </a>
                                            <button
                                                onClick={() => setNotifyingTicket(tkt)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 transition-colors shadow-sm"
                                            >
                                                <Send className="w-3.5 h-3.5" /> Notifier
                                            </button>
                                            <button
                                                disabled={isSending}
                                                onClick={() => handleCloseTicket(tkt)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold text-xs hover:bg-slate-900 transition-colors shadow-sm disabled:opacity-50"
                                            >
                                                <CheckCircle2 className="w-3.5 h-3.5" /> Fermer
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {readyTickets.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="py-8 text-center text-slate-400">
                                        Aucun appareil en attente de livraison client pour le moment.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Notification Modal Dialog */}
            {notifyingTicket && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-amber-200 dark:border-slate-800 animate-in zoom-in-95 duration-200">
                        <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100 mb-2">
                            Notifier le client {notifyingTicket.client?.name}
                        </h3>
                        <p className="text-xs text-slate-500 mb-6">
                            Ticket n° <strong>{notifyingTicket.ticket_number}</strong> — Choisissez le canal d'envoi pour prévenir le client de la mise à disposition de son appareil.
                        </p>

                        <div className="space-y-3">
                            <button
                                disabled={isSending || !notifyingTicket.client?.phone_primary}
                                onClick={() => handleSendNotification(notifyingTicket, 'sms')}
                                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-amber-500 hover:bg-amber-50 text-slate-700 font-bold text-sm transition-colors disabled:opacity-50"
                            >
                                <span className="flex items-center gap-2">
                                    <PhoneCall className="w-4 h-4 text-amber-600" /> Envoi SMS ({notifyingTicket.client?.phone_primary})
                                </span>
                                <Send className="w-4 h-4 text-amber-600" />
                            </button>

                            <button
                                disabled={isSending || !notifyingTicket.client?.email}
                                onClick={() => handleSendNotification(notifyingTicket, 'email')}
                                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50 text-slate-700 font-bold text-sm transition-colors disabled:opacity-50"
                            >
                                <span className="flex items-center gap-2">
                                    <Send className="w-4 h-4 text-indigo-600" /> Envoi E-mail ({notifyingTicket.client?.email || 'Non renseigné'})
                                </span>
                                <Send className="w-4 h-4 text-indigo-600" />
                            </button>
                        </div>

                        <div className="mt-6 flex justify-end">
                            <button
                                onClick={() => setNotifyingTicket(null)}
                                className="px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-100 font-semibold text-xs transition-colors"
                            >
                                Annuler
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
