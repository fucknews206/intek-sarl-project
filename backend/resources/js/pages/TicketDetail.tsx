import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
    Download, 
    User, 
    Calendar, 
    FileText, 
    Wrench, 
    MessageSquare, 
    AlertTriangle,
    Loader2,
    CheckCircle,
    UserCheck,
    ArrowLeft,
    MapPin,
    History,
    Sparkles,
    Phone,
    Building2,
    Shield,
    HardDrive,
    Send,
    Tag,
    Clock,
    CheckCircle2
} from 'lucide-react';
import api, { getStoredUser } from '../lib/api';
import SlaCountdown from '../components/SlaCountdown';

const STATUS_META: Record<string, { label: string; dot: string; badge: string }> = {
    'NOUVEAU': { label: 'NOUVEAU', dot: 'bg-blue-800', badge: 'bg-blue-100 text-blue-800 border-blue-200' },
    'EN COURS': { label: 'EN COURS', dot: 'bg-violet-500', badge: 'bg-violet-100 text-violet-700 border-violet-200' },
    'EN ATTENTE': { label: 'EN ATTENTE', dot: 'bg-yellow-500', badge: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    'EN PAUSE': { label: 'EN PAUSE', dot: 'bg-blue-500', badge: 'bg-blue-100 text-blue-700 border-blue-200' },
    'RÉSOLU': { label: 'RÉSOLU', dot: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    'FERMÉ': { label: 'FERMÉ', dot: 'bg-slate-700', badge: 'bg-slate-200 text-slate-700 border-slate-300' },
};

export default function TicketDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [ticket, setTicket] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [technicians, setTechnicians] = useState<any[]>([]);
    
    // Action form states
    const [selectedTech, setSelectedTech] = useState('');
    const [statusComment, setStatusComment] = useState('');
    const [commentContent, setCommentContent] = useState('');
    const [actionLoading, setActionLoading] = useState(false);
    const [clientNotice, setClientNotice] = useState('');
    const [holdStatus, setHoldStatus] = useState<'EN PAUSE' | 'EN ATTENTE' | 'RÉSOLU' | null>(null);
    const [holdReason, setHoldReason] = useState('');
    const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

    // Client Communication Center state
    const [commMode, setCommMode] = useState<'sms' | 'email'>('sms');
    const [commSubject, setCommSubject] = useState('');
    const [commMessage, setCommMessage] = useState('');
    const [commSending, setCommSending] = useState(false);
    const [commFeedback, setCommFeedback] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);

    const user = getStoredUser();
    const permissions: string[] = user?.permissions || [];
    const roles: string[] = user?.roles || (user?.role ? [user.role] : []);
    const can = (permission: string) => permissions.includes(permission);
    const canComment = !roles.some(role => ['ADS', 'Administrateur'].includes(role)) && can('add_comments');
    const [recommendations, setRecommendations] = useState<any[]>([]);

    const hasPhone = Boolean(ticket?.client?.phone_primary && ticket.client.phone_primary.trim().length >= 6);
    const hasEmail = Boolean(ticket?.client?.email && ticket.client.email.includes('@'));

    useEffect(() => {
        if (ticket) {
            if (!commSubject) {
                setCommSubject(`GRID — Mise à jour de votre appareil (${ticket.ticket_number})`);
            }
            if (!hasPhone && hasEmail && commMode === 'sms') {
                setCommMode('email');
            } else if (hasPhone && !hasEmail && commMode === 'email') {
                setCommMode('sms');
            }
        }
    }, [ticket]);

    const applyTemplate = (templateType: 'under_repair' | 'need_info' | 'repair_completed', targetMode?: 'sms' | 'email') => {
        const mode = targetMode || commMode;
        if (targetMode && targetMode !== commMode) {
            setCommMode(targetMode);
        }
        const clientName = ticket?.client?.name || 'Client';
        const ticketNo = ticket?.ticket_number || '';
        const deviceLabel = ticket?.devices?.[0] ? `${ticket.devices[0].brand || ''} ${ticket.devices[0].model || ''}`.trim() : 'votre appareil';
        const waitingReason = ticket?.waiting_reason || 'une information complémentaire';

        if (mode === 'sms') {
            if (templateType === 'under_repair') {
                setCommMessage(`Bonjour ${clientName}, votre appareil (${deviceLabel}) est actuellement en cours de réparation. Nous vous tiendrons informé dès qu'il sera prêt. GRID.`);
            } else if (templateType === 'need_info') {
                setCommMessage(`Bonjour ${clientName}, nous avons besoin d'informations complémentaires concernant votre appareil (Ticket #${ticketNo}) : ${waitingReason}. Merci de contacter notre service SAV.`);
            } else if (templateType === 'repair_completed') {
                setCommMessage(`Bonjour ${clientName}, la réparation de votre appareil (${deviceLabel}) associée au ticket #${ticketNo} est terminée. Vous pouvez venir le récupérer. GRID.`);
            }
        } else {
            setCommSubject(`GRID — Mise à jour dossier #${ticketNo}`);
            if (templateType === 'under_repair') {
                setCommMessage(`Bonjour ${clientName},\n\nVotre appareil (${deviceLabel}) déposé sous le ticket #${ticketNo} est actuellement en cours de traitement par nos techniciens.\nNous vous tiendrons informé dès l'achèvement des travaux.\n\nCordialement,\nService Client GRID`);
            } else if (templateType === 'need_info') {
                setCommMessage(`Bonjour ${clientName},\n\nNous avons besoin d'informations complémentaires concernant votre dossier #${ticketNo} :\n${waitingReason}\n\nMerci de contacter au plus vite notre service après-vente.\n\nCordialement,\nService Client GRID`);
            } else if (templateType === 'repair_completed') {
                setCommMessage(`Bonjour ${clientName},\n\nLa réparation de votre appareil (${deviceLabel}) pour le ticket #${ticketNo} est terminée.\nVotre équipement a été contrôlé et est disponible pour récupération dans nos locaux.\n\nCordialement,\nService Client GRID`);
            }
        }
    };

    const handleSendCommunication = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!commMessage.trim() || commSending) return;

        const endpoint = commMode === 'email'
            ? `/tickets/${ticket.id}/communications/email`
            : `/tickets/${ticket.id}/communications/sms`;

        const payload = commMode === 'email'
            ? { subject: commSubject, message: commMessage, recipient: ticket?.client?.email }
            : { message: commMessage, recipient: ticket?.client?.phone_primary };

        setCommSending(true);
        setCommFeedback(null);

        try {
            const res = await api.post(endpoint, payload);
            const log = res.data?.communication;
            const status = (log?.status || '').toLowerCase();

            if (status === 'simulation') {
                setCommFeedback({ kind: 'info', text: '⚪ Communication enregistrée en mode simulation (aucun envoi réseau).' });
            } else if (['accepted', 'queued', 'sending', 'sent', 'delivered'].includes(status)) {
                const pName = log?.provider === 'africastalking' ? "Africa's Talking SMS" : (log?.provider === 'twilio' ? 'Twilio SMS' : 'Service SMS');
                const providerBadge = commMode === 'email' ? 'Gmail SMTP' : pName;
                setCommFeedback({ kind: 'success', text: `✓ Message accepté par ${providerBadge} ! (ID: ${log?.provider_message_id || 'OK'})` });
            }
            setCommMessage('');
            await fetchTicketDetails();
        } catch (err: any) {
            console.error(err);
            const errorMsg = err.response?.data?.message || 'Échec de l’envoi de la communication.';
            setCommFeedback({ kind: 'error', text: `✗ ${errorMsg}` });
        } finally {
            setCommSending(false);
        }
    };

    const handleRetryCommunication = (log: any) => {
        if (log.channel === 'email') {
            setCommMode('email');
            setCommSubject(log.subject || `GRID — Réenvoi ticket #${ticket.ticket_number}`);
            setCommMessage(log.message || '');
        } else {
            setCommMode('sms');
            setCommMessage(log.message || '');
        }
        setCommFeedback({ kind: 'info', text: `Message rechargé dans le formulaire prêt à être réenvoyé via ${log.channel.toUpperCase()}.` });
        document.getElementById('communication-client-section')?.scrollIntoView({ behavior: 'smooth' });
    };

    const fetchTicketDetails = async () => {
        setLoading(true);
        try {
            const res = await api.get(`/tickets/${id}`);
            setTicket(res.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadPdf = async () => {
        if (!ticket || actionLoading) return;

        setActionLoading(true);
        setFeedback(null);

        try {
            const response = await api.get(`/tickets/${ticket.id}/pdf`, {
                responseType: 'blob',
            });
            const pdfUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = pdfUrl;
            link.download = `bon-depot-${ticket.ticket_number}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(pdfUrl);
            setFeedback({ kind: 'success', text: 'Le bon de dépôt PDF a été téléchargé.' });
        } catch (err: any) {
            setFeedback({ kind: 'error', text: err.response?.data?.message || 'Impossible de générer le bon de dépôt PDF.' });
        } finally {
            setActionLoading(false);
        }
    };

    const fetchTechnicians = async () => {
        try {
            const res = await api.get('/technicians');
            setTechnicians(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => {
        fetchTicketDetails();
        if (can('assign_tickets')) {
            fetchTechnicians();
            api.get(`/tickets/${id}/recommendations`).then(res => setRecommendations(res.data.recommendations || [])).catch(() => undefined);
        }
    }, [id]);

    const handleAssign = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTech) return;
        
        setActionLoading(true);
        try {
            await api.post(`/tickets/${ticket.id}/assign`, { technician_id: selectedTech });
            setSelectedTech('');
            await fetchTicketDetails();
        } catch (err) {
            console.error(err);
        } finally {
            setActionLoading(false);
        }
    };

    const handleStatusUpdate = async (newStatus: string, defaultComment?: string) => {
        setActionLoading(true);
        try {
            await api.put(`/tickets/${ticket.id}/status`, {
                status: newStatus,
                comment: statusComment || defaultComment || `Changement de statut vers ${newStatus}`
            });
            setStatusComment('');
            await fetchTicketDetails();
        } catch (err) {
            console.error(err);
        } finally {
            setActionLoading(false);
        }
    };

    const handleAddComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!commentContent.trim()) return;

        setActionLoading(true);
        setFeedback(null);
        try {
            await api.post(`/tickets/${ticket.id}/comments`, {
                content: commentContent,
                type: roles.includes('Chef de Service') ? 'service_note' : 'technical_report'
            });
            setCommentContent('');
            await fetchTicketDetails();
            setFeedback({ kind: 'success', text: 'Commentaire publié avec succès.' });
        } catch (err: any) {
            console.error(err);
            setFeedback({ kind: 'error', text: err.response?.data?.message || 'Impossible de publier le commentaire.' });
        } finally {
            setActionLoading(false);
        }
    };

    const submitHoldRequest = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!holdStatus || !holdReason.trim()) return;
        setActionLoading(true); setFeedback(null);
        try {
            await api.post(`/tickets/${ticket.id}/hold-requests`, { status: holdStatus, reason: holdReason });
            setFeedback({ kind: 'success', text: 'Demande envoyée au Chef de Service pour validation.' });
            setHoldStatus(null); setHoldReason('');
            await fetchTicketDetails();
        } catch (err: any) {
            console.error(err);
            setFeedback({ kind: 'error', text: err.response?.data?.message || 'Impossible d’envoyer la demande.' });
        } finally { setActionLoading(false); }
    };

    const reviewHoldRequest = async (requestId: number, approve: boolean) => {
        const comment = window.prompt(approve ? 'Commentaire de validation (facultatif)' : 'Motif du refus (obligatoire)');
        if (comment === null || (!approve && !comment.trim())) return;
        setActionLoading(true); setFeedback(null);
        try {
            await api.put(`/tickets/${ticket.id}/hold-requests/${requestId}`, { approve, comment });
            setFeedback({ kind: 'success', text: approve ? 'Demande approuvée.' : 'Demande refusée ; le technicien a été informé.' });
            await fetchTicketDetails();
        } catch (err: any) {
            console.error(err);
            setFeedback({ kind: 'error', text: err.response?.data?.message || 'Impossible de traiter la demande.' });
        } finally { setActionLoading(false); }
    };

    const notifyClient = async (channel: 'email' | 'sms') => {
        setActionLoading(true);
        try {
            await api.post(`/tickets/${ticket.id}/notify-client`, { channel, message: clientNotice || undefined });
            setClientNotice('');
            await fetchTicketDetails();
        } catch (err) { console.error(err); } finally { setActionLoading(false); }
    };

    if (loading) {
        return (
            <div className="flex h-96 items-center justify-center gap-3 text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                <span className="text-sm font-semibold">Chargement de la fiche ticket…</span>
            </div>
        );
    }

    if (!ticket) {
        return (
            <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto opacity-60" />
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Ticket introuvable</h3>
                <Link to="/tickets" className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 hover:underline">
                    <ArrowLeft className="w-4 h-4" /> Retourner au registre
                </Link>
            </div>
        );
    }

    const currentStatus = ticket.current_status;
    const statusMeta = STATUS_META[currentStatus] || { label: currentStatus, dot: 'bg-slate-400', badge: 'bg-slate-100 text-slate-600' };
    const isTechAssigned = ticket.assignments?.some((a: any) => a.technician?.user_id === user?.id);

    return (
        <div className="max-w-6xl mx-auto space-y-6 animate-fade-slide-up">
            {/* Top Bar Navigation */}
            <div className="flex items-center justify-between">
                <Link
                    to="/tickets"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm"
                >
                    <ArrowLeft className="w-4 h-4" /> Retour au registre
                </Link>
                <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-xs font-bold rounded-xl shadow-lg shadow-amber-500/20 transition-all cursor-pointer hover:scale-[1.02]"
                >
                    {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    Télécharger le Bon de Dépôt (PDF)
                </button>
            </div>

            {/* Main Ticket Banner Header */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm relative overflow-hidden">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 relative z-10">
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 font-mono font-black text-sm">
                                {ticket.ticket_number}
                            </span>
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusMeta.badge}`}>
                                <span className={`w-2 h-2 rounded-full ${statusMeta.dot}`} />
                                {statusMeta.label}
                            </span>
                            <SlaCountdown sla={ticket.sla} depositDate={ticket.deposit_date} />
                        </div>

                        <div>
                            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                                Intervention pour {ticket.client?.name}
                            </h1>
                            <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                                <span>Déposé le {new Date(ticket.deposit_date).toLocaleDateString('fr-FR')} par <strong>{ticket.ads?.name || 'Agent ADS'}</strong></span>
                                <span>•</span>
                                <span className="font-mono">Fiche N° {ticket.deposit_number || '—'}</span>
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-slate-800 pt-4 lg:pt-0 lg:pl-6">
                        <div className="text-left lg:text-right">
                            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Type d'Intervention</div>
                            <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">{ticket.intervention_type}</div>
                        </div>
                        <div className="text-left lg:text-right border-l border-slate-100 dark:border-slate-800 pl-4">
                            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Garantie Matériel</div>
                            <div className={`text-sm font-bold mt-0.5 ${ticket.has_warranty ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
                                {ticket.has_warranty ? '✓ Sous Garantie' : 'Hors Garantie'}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Layout Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left 2 Columns: Equipment, AI Insights & Discussion */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Device list */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <HardDrive className="w-5 h-5 text-amber-500" />
                                Appareil(s) Déposé(s) ({ticket.devices?.length || 0})
                            </h3>
                        </div>

                        {ticket.devices?.map((dev: any, idx: number) => (
                            <div key={dev.id} className="space-y-4">
                                {idx > 0 && <hr className="border-slate-100 dark:border-slate-800" />}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Catégorie / Marque / Modèle</span>
                                        <span className="text-sm font-black text-slate-800 dark:text-slate-100 mt-1 block">
                                            {dev.category} — {dev.brand} {dev.model}
                                        </span>
                                    </div>

                                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">N° de Série</span>
                                        <span className="text-sm font-mono font-bold text-slate-800 dark:text-slate-100 mt-1 block">
                                            {dev.serial_number || 'Non renseigné'}
                                        </span>
                                    </div>

                                    {dev.visual_state && (
                                        <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">État Visuel au Dépôt</span>
                                            <span className="text-xs text-slate-700 dark:text-slate-300 mt-1 block">{dev.visual_state}</span>
                                        </div>
                                    )}

                                    <div className="sm:col-span-2 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 p-4 rounded-2xl border border-amber-200/60 dark:border-amber-900/40">
                                        <span className="text-[10px] font-black text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                                            <AlertTriangle className="w-3.5 h-3.5" /> Panne / Symptôme Signalé
                                        </span>
                                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                                            {dev.defect_description}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* AI Insights & Repair History Match */}
                    {ticket.repair_insights?.length > 0 && (
                        <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white border border-indigo-700/50 rounded-3xl p-6 shadow-xl relative overflow-hidden space-y-4">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
                                    <Sparkles className="w-4 h-4 text-indigo-300 animate-pulse" />
                                </div>
                                <div>
                                    <h3 className="text-base font-black tracking-tight">Assistant IA — Pannes Similaires & Solutions</h3>
                                    <p className="text-[11px] text-indigo-200">Recommandations basées sur l'historique de réparation InTek</p>
                                </div>
                            </div>

                            <div className="space-y-2.5 pt-2">
                                {ticket.repair_insights.slice(0, 3).map((insight: any, i: number) => (
                                    <div key={i} className="rounded-2xl bg-white/10 backdrop-blur-md p-3.5 border border-white/10 space-y-1.5">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-bold text-indigo-200">Réparation {insight.ticket_number}</span>
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold">
                                                Match {insight.probability}%
                                            </span>
                                        </div>
                                        <p className="text-xs text-white font-medium">
                                            Solution : {insight.solution || 'Rapport technique standard appliqué.'}
                                        </p>
                                        {insight.technician && (
                                            <div className="text-[10px] text-indigo-300/80 pt-1">
                                                Par {insight.technician} {insight.duration_minutes ? `• Durée approx : ${Math.round(insight.duration_minutes / 60 * 10) / 10}h` : ''}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Comments & Reports Feed */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6">
                        <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                            <MessageSquare className="w-5 h-5 text-amber-500" />
                            Commentaires & Rapports Techniques ({ticket.comments?.length || 0})
                        </h3>

                        {feedback && (
                            <div className={`rounded-xl border px-4 py-3 text-xs font-bold ${feedback.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
                                {feedback.kind === 'success' ? '✅ ' : '❌ '}{feedback.text}
                            </div>
                        )}

                        <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1">
                            {ticket.comments?.map((comment: any) => (
                                <div 
                                    key={comment.id} 
                                    className={`p-4 rounded-2xl border transition-all ${
                                        comment.type === 'diagnostic' 
                                            ? 'bg-blue-50/70 border-blue-200/80 dark:bg-blue-950/20 dark:border-blue-900/40' 
                                            : comment.type === 'technical_report'
                                            ? 'bg-purple-50/70 border-purple-200/80 dark:bg-purple-950/20 dark:border-purple-900/40'
                                            : 'bg-slate-50 dark:bg-slate-950 border-slate-100 dark:border-slate-800'
                                    }`}
                                >
                                    <div className="flex items-center justify-between text-xs mb-2">
                                        <span className="font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                            <User className="w-3.5 h-3.5 text-slate-400" />
                                            {comment.user?.name}
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-medium">
                                            {new Date(comment.created_at).toLocaleString('fr-FR')}
                                        </span>
                                    </div>
                                    {comment.type !== 'comment' && (
                                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider mb-2 ${
                                            comment.type === 'diagnostic' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' : 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                                        }`}>
                                            {comment.type === 'diagnostic' ? 'Rapport de Diagnostic' : 'Rapport Technique (Réparation)'}
                                        </span>
                                    )}
                                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{comment.content}</p>
                                    {roles.includes('Technicien') && comment.user_id === user?.id && (
                                        <button type="button" onClick={() => setCommentContent(comment.content)} className="mt-3 text-[11px] font-bold text-amber-600 hover:text-amber-700 dark:text-amber-400">
                                            Modifier mon commentaire
                                        </button>
                                    )}
                                </div>
                            ))}
                            {(!ticket.comments || ticket.comments.length === 0) && (
                                <div className="text-center py-8 text-slate-400 text-xs">Aucune note pour le moment.</div>
                            )}
                        </div>

                        {/* Add comment form */}
                        {canComment && (
                            <form onSubmit={handleAddComment} className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
                                <div className="flex items-center justify-between gap-3">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">{roles.includes('Technicien') ? 'Mon commentaire technique actuel' : 'Ajouter une Note'}</label>
                                </div>
                                <textarea
                                    value={commentContent}
                                    onChange={(e) => setCommentContent(e.target.value)}
                                    required
                                    rows={3}
                                    placeholder="Description : indiquez directement ce qui a été fait…"
                                    className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:border-amber-500 placeholder:text-slate-400"
                                />
                                <button
                                    type="submit"
                                    disabled={actionLoading}
                                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer"
                                >
                                    {actionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                    {actionLoading ? 'Enregistrement…' : roles.includes('Technicien') ? 'Enregistrer mon commentaire' : 'Publier la Note'}
                                </button>
                            </form>
                        )}
                    </div>
                </div>

                {/* Right Column: Actions & Meta Details */}
                <div className="space-y-6">
                    {/* Role Workflow Action Box */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="text-base font-black text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                            Actions de Supervision
                        </h3>

                        {actionLoading ? (
                            <div className="flex py-6 justify-center">
                                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {roles.includes('ADS') && ticket.unseen_tasks?.some((item: any) => item.kind === 'chef_ticket') && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-900">⚠️ Le Chef de Service n’a pas encore consulté ce ticket.</div>}
                                {roles.includes('Chef de Service') && ticket.unseen_tasks?.some((item: any) => item.kind === 'technician_ticket') && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-900">⚠️ Le technicien affecté n’a pas encore consulté ce ticket.</div>}
                                {/* ADS Client Notification Trigger */}
                                {roles.includes('ADS') && currentStatus === 'RÉSOLU' && (
                                    <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 space-y-2 dark:bg-sky-950/30 dark:border-sky-900/40">
                                        <p className="text-xs font-bold text-sky-900 dark:text-sky-300">Notifier le Client (Prêt à Récupérer)</p>
                                        <textarea value={clientNotice} onChange={e => setClientNotice(e.target.value)} rows={2} placeholder="Appareil prêt à la réception InTek." className="w-full rounded-xl border border-sky-200 bg-white p-2.5 text-xs dark:bg-slate-950 dark:border-sky-900" />
                                        <div className="flex gap-2">
                                            <button onClick={() => notifyClient('email')} className="flex-1 rounded-xl bg-sky-600 hover:bg-sky-700 py-2 text-xs font-bold text-white transition-colors cursor-pointer">E-mail</button>
                                            <button onClick={() => notifyClient('sms')} className="flex-1 rounded-xl bg-slate-800 hover:bg-slate-900 py-2 text-xs font-bold text-white transition-colors cursor-pointer">SMS</button>
                                        </div>
                                        {can('close_tickets') && (
                                            <button onClick={() => handleStatusUpdate('FERMÉ', 'Clôture par ADS après information du client.')} className="w-full rounded-xl bg-slate-800 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-900">
                                                Confirmer la récupération et fermer le ticket
                                            </button>
                                        )}
                                    </div>
                                )}
                                {roles.includes('ADS') && currentStatus === 'EN ATTENTE' && (
                                    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-amber-950">
                                        <p className="text-xs font-black">⚠️ Information client requise</p>
                                        <p className="text-xs">{ticket.waiting_reason || 'Le technicien attend une information du client.'}</p>
                                        <div className="flex gap-2"><button onClick={() => notifyClient('email')} className="flex-1 rounded-xl bg-amber-600 py-2 text-xs font-bold text-white">📧 Contacter par e-mail</button><button onClick={() => notifyClient('sms')} className="flex-1 rounded-xl bg-slate-800 py-2 text-xs font-bold text-white">📱 Contacter par SMS</button></div>
                                    </div>
                                )}

                                {/* Chef de Service Assignment Form */}
                                {can('assign_tickets') && currentStatus === 'NOUVEAU' && (
                                    <form onSubmit={handleAssign} className="space-y-3">
                                        {recommendations[0] && (
                                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-900/40 dark:text-emerald-300">
                                                <div className="font-bold">Suggestion IA : {recommendations[0].technician?.user?.name}</div>
                                                <div className="text-[10px] mt-0.5 text-emerald-700 dark:text-emerald-400">Score de pertinence : {recommendations[0].score}%</div>
                                            </div>
                                        )}
                                        <div className="space-y-1">
                                            <label className="text-[10px] font-black uppercase text-slate-400">Technicien à Affecter</label>
                                            <select
                                                value={selectedTech}
                                                onChange={(e) => setSelectedTech(e.target.value)}
                                                required
                                                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold focus:outline-none"
                                            >
                                                <option value="">Choisir un technicien…</option>
                                                {technicians.map((t) => (
                                                    <option key={t.id} value={t.id}>{t.user?.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <button
                                            type="submit"
                                            className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-500/20 transition-all cursor-pointer"
                                        >
                                            Valider l'Affectation
                                        </button>
                                    </form>
                                )}

                                {/* Technician proposals: they never change the official status directly. */}
                                {isTechAssigned && (can('perform_diagnostics') || can('perform_repairs')) && (
                                    <div className="space-y-2">
                                        {ticket.status_requests?.filter((item: any) => item.state === 'pending' || item.state === 'refused').map((item: any) => (
                                            <div key={item.id} className={`rounded-xl border p-3 text-xs ${item.state === 'refused' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                                                <strong>{item.state === 'refused' ? 'Demande refusée' : 'Demande en attente de validation'}</strong> — {item.requested_status}<br />
                                                {item.state === 'refused' ? `Motif du Chef : ${item.review_comment || 'Aucun motif indiqué.'}` : `Motif envoyé : ${item.reason}`}
                                            </div>
                                        ))}
                                        {currentStatus === 'EN COURS' && (
                                            <>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <button onClick={() => setHoldStatus('EN PAUSE')} className="py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl">⏸ Proposer une pause</button>
                                                    <button onClick={() => setHoldStatus('EN ATTENTE')} className="py-2.5 bg-yellow-500 hover:bg-yellow-600 text-slate-900 font-bold text-xs rounded-xl">⏳ Proposer une attente</button>
                                                </div>
                                                <button onClick={() => setHoldStatus('RÉSOLU')} className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer">✅ Proposer la résolution</button>
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* Chef Validation Steps */}
                                {(can('validate_diagnostics') || can('validate_repairs')) && (
                                    <div className="space-y-2">
                                        <label className="block text-[10px] font-black uppercase text-slate-400">Changer le statut</label>
                                        <select value="" onChange={(e) => e.target.value && handleStatusUpdate(e.target.value, 'Intervention du Chef de Service.')} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:bg-slate-950 dark:border-slate-700">
                                            <option value="">{currentStatus} ▼</option>
                                            {['EN COURS', 'EN ATTENTE', 'EN PAUSE', 'RÉSOLU'].filter(status => status !== currentStatus).map(status => <option key={status} value={status}>{status}</option>)}
                                        </select>
                                        {ticket.status_requests?.filter((item: any) => item.state === 'pending').map((item: any) => (
                                            <div key={item.id} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                                                <strong>⚠ Demande {item.requested_status}</strong><br />{item.requester?.name} : {item.reason}
                                                <div className="flex gap-2"><button onClick={() => reviewHoldRequest(item.id, true)} className="flex-1 rounded-lg bg-emerald-600 py-2 font-bold text-white">Approuver</button><button onClick={() => reviewHoldRequest(item.id, false)} className="flex-1 rounded-lg bg-red-600 py-2 font-bold text-white">Refuser</button></div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Workflow Contextual Action Banners */}
                                {currentStatus === 'EN ATTENTE' && (
                                    <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-2xl p-3.5 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-black uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                                ⚠ Info client nécessaire
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-amber-700 dark:text-amber-400">
                                            Raison : <strong>{ticket.waiting_reason || 'Information manquante'}</strong>
                                        </p>
                                        <div className="flex flex-wrap gap-2 pt-1">
                                            {hasPhone && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        applyTemplate('need_info', 'sms');
                                                        document.getElementById('communication-client-section')?.scrollIntoView({ behavior: 'smooth' });
                                                    }}
                                                    className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shadow-sm transition-all flex items-center gap-1"
                                                >
                                                    📱 SMS au client
                                                </button>
                                            )}
                                            {hasEmail && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        applyTemplate('need_info', 'email');
                                                        document.getElementById('communication-client-section')?.scrollIntoView({ behavior: 'smooth' });
                                                    }}
                                                    className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shadow-sm transition-all flex items-center gap-1"
                                                >
                                                    📧 E-mail au client
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {currentStatus === 'RÉSOLU' && (
                                    <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl p-3.5 space-y-2">
                                        <span className="text-xs font-black uppercase text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                                            ✅ Réparation terminée
                                        </span>
                                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                            L'appareil est réparé et prêt à être restitué au client.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                applyTemplate('repair_completed', hasPhone ? 'sms' : 'email');
                                                document.getElementById('communication-client-section')?.scrollIntoView({ behavior: 'smooth' });
                                            }}
                                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-sm transition-all flex items-center gap-1"
                                        >
                                            🔔 Informer le client
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Client Communication Center Section */}
                    <div id="communication-client-section" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                            <div>
                                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                                    <span>💬 COMMUNICATION CLIENT</span>
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Client : <strong className="text-slate-700 dark:text-slate-200">{ticket.client?.name || 'Client Inconnu'}</strong>
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] flex items-center gap-1 ${
                                    hasPhone 
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' 
                                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                }`}>
                                    {hasPhone ? '✓ Téléphone disponible' : '⚠ Numéro non renseigné'}
                                </span>
                                <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] flex items-center gap-1 ${
                                    hasEmail 
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' 
                                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                }`}>
                                    {hasEmail ? '✓ Email disponible' : '⚠ E-mail non renseigné'}
                                </span>
                            </div>
                        </div>

                        {/* Communication Form for Authorized Roles */}
                        {(roles.some(r => ['ADS', 'Chef de Service', 'Administrateur'].includes(r)) || can('notify_clients')) && (
                            <form onSubmit={handleSendCommunication} className="space-y-4">
                                {/* Mode selection tabs */}
                                <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                                    <button
                                        type="button"
                                        disabled={!hasPhone}
                                        onClick={() => setCommMode('sms')}
                                        className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 ${
                                            commMode === 'sms'
                                                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
                                        }`}
                                    >
                                        📱 SMS Client {!hasPhone && '(Indisponible)'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!hasEmail}
                                        onClick={() => setCommMode('email')}
                                        className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 ${
                                            commMode === 'email'
                                                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
                                        }`}
                                    >
                                        📧 E-mail Gmail {!hasEmail && '(Indisponible)'}
                                    </button>
                                </div>

                                {/* Quick Templates Selector */}
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                        Modèles de messages intelligents :
                                    </label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => applyTemplate('under_repair')}
                                            className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs border border-slate-200 dark:border-slate-700 transition-all flex items-center gap-1"
                                        >
                                            🛠 En cours de réparation
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => applyTemplate('need_info')}
                                            className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs border border-slate-200 dark:border-slate-700 transition-all flex items-center gap-1"
                                        >
                                            ❓ Information requise
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => applyTemplate('repair_completed')}
                                            className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs border border-slate-200 dark:border-slate-700 transition-all flex items-center gap-1"
                                        >
                                            ✅ Réparation terminée
                                        </button>
                                    </div>
                                </div>

                                {/* Email Subject field if Mode === Email */}
                                {commMode === 'email' && (
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                            Objet de l'e-mail :
                                        </label>
                                        <input
                                            type="text"
                                            value={commSubject}
                                            onChange={(e) => setCommSubject(e.target.value)}
                                            placeholder="Objet de l'e-mail..."
                                            className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        />
                                    </div>
                                )}

                                {/* Message Body Field */}
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                            Contenu du message ({commMode === 'email' ? 'E-mail' : 'SMS'}) :
                                        </label>
                                        {commMode === 'sms' && (
                                            <span className="text-[11px] font-mono text-slate-400">
                                                {commMessage.length} / 160 caractères ({Math.ceil(commMessage.length / 160) || 1} SMS)
                                            </span>
                                        )}
                                    </div>
                                    <textarea
                                        rows={4}
                                        value={commMessage}
                                        onChange={(e) => setCommMessage(e.target.value)}
                                        placeholder={commMode === 'sms' ? 'Saisissez le texte du SMS à envoyer...' : 'Saisissez le corps de l\'e-mail...'}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>

                                {/* Feedback alert */}
                                {commFeedback && (
                                    <div className={`p-3 rounded-2xl text-xs font-semibold border ${
                                        commFeedback.kind === 'success'
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50'
                                            : commFeedback.kind === 'error'
                                            ? 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50'
                                            : 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900/50'
                                    }`}>
                                        {commFeedback.text}
                                    </div>
                                )}

                                {/* Send Button */}
                                <div className="flex items-center justify-end">
                                    <button
                                        type="submit"
                                        disabled={commSending || !commMessage.trim() || (commMode === 'sms' && !hasPhone) || (commMode === 'email' && !hasEmail)}
                                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                                    >
                                        {commSending ? (
                                            <>
                                                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                                Envoi en cours...
                                            </>
                                        ) : (
                                            <>
                                                {commMode === 'sms' ? '📲 Envoyer le SMS Twilio' : '📧 Envoyer l\'e-mail Gmail'}
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* Communication History Feed */}
                        <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                                Historique des communications ({ticket.notification_logs?.filter((l: any) => ['email', 'sms'].includes(l.channel))?.length || 0})
                            </h4>

                            {(!ticket.notification_logs || ticket.notification_logs.filter((l: any) => ['email', 'sms'].includes(l.channel)).length === 0) ? (
                                <p className="text-xs text-slate-400 italic py-2">Aucune communication enregistrée pour ce ticket.</p>
                            ) : (
                                <div className="space-y-2.5">
                                    {ticket.notification_logs.filter((log: any) => ['email', 'sms'].includes(log.channel)).map((log: any) => {
                                        const statusLower = (log.status || '').toLowerCase();
                                        let badgeStyle = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
                                        let statusLabel = log.status;
                                        let icon = '⚪';

                                        if (statusLower === 'simulation') {
                                            badgeStyle = 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300';
                                            statusLabel = 'Mode simulation';
                                            icon = '⚪';
                                        } else if (['accepted', 'queued', 'sending', 'sent'].includes(statusLower)) {
                                            badgeStyle = 'bg-sky-100 text-sky-800 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900/40';
                                            statusLabel = log.channel === 'email' ? 'Accepté par Gmail' : 'Accepté par Twilio';
                                            icon = '🔵';
                                        } else if (statusLower === 'delivered') {
                                            badgeStyle = 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/40';
                                            statusLabel = 'Livré au destinataire';
                                            icon = '🟢';
                                        } else if (['failed', 'undelivered', 'bounced'].includes(statusLower)) {
                                            badgeStyle = 'bg-red-100 text-red-800 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/40';
                                            statusLabel = 'Échec d\'envoi';
                                            icon = '🔴';
                                        }

                                        return (
                                            <div key={log.id} className="rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                                        {log.channel === 'email' ? '📧 E-mail' : '📱 SMS'} — {log.recipient}
                                                    </span>
                                                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${badgeStyle}`}>
                                                        {icon} {statusLabel}
                                                    </span>
                                                </div>

                                                {log.subject && (
                                                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                                        Objet : {log.subject}
                                                    </div>
                                                )}

                                                <div className="text-[11px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900/60 p-2 rounded-xl border border-slate-200/50 dark:border-slate-800/50 whitespace-pre-wrap font-sans">
                                                    {log.message}
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-500 font-mono gap-2 pt-0.5">
                                                    <span>
                                                        Envoyé par : {log.sender?.name || 'Système'} le {new Date(log.sent_at || log.created_at).toLocaleString('fr-FR')}
                                                    </span>
                                                    {log.provider_message_id && (
                                                        <span className="bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 rounded font-mono">
                                                            ID : {log.provider_message_id}
                                                        </span>
                                                    )}
                                                </div>

                                                {log.error_message && (
                                                    <div className="mt-1.5 p-2 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-[11px] font-semibold border border-red-200 dark:border-red-900/40 flex items-center justify-between gap-2">
                                                        <span>❌ Erreur : {log.error_message}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRetryCommunication(log)}
                                                            className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] shadow-sm transition-all"
                                                        >
                                                            🔄 Réessayer
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Client Info Card */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="text-base font-black text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                            Fiche Client & Contact
                        </h3>

                        <div className="space-y-3 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-slate-400 flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> Client :</span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">{ticket.client?.name}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-slate-400 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Téléphone :</span>
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{ticket.client?.phone_primary}</span>
                            </div>
                            {ticket.client?.company && (
                                <div className="flex items-center justify-between">
                                    <span className="text-slate-400 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" /> Société :</span>
                                    <span className="font-bold text-slate-800 dark:text-slate-200">{ticket.client.company.name}</span>
                                </div>
                            )}
                            <div className="flex items-center justify-between">
                                <span className="text-slate-400 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> Ville :</span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">{ticket.client?.city}</span>
                            </div>

                            {ticket.accessories?.length > 0 && (
                                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                                    <span className="text-[10px] font-black uppercase text-slate-400 block">Accessoires Remis</span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {ticket.accessories.map((acc: any) => (
                                            <span key={acc.id} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold">
                                                {acc.accessory_name}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Timeline History */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="text-base font-black text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                            <History className="w-4 h-4 text-amber-500" />
                            Historique des Rôles
                        </h3>
                        <div className="relative border-l border-slate-200 dark:border-slate-800 ml-3 space-y-5">
                            {ticket.status_history?.map((h: any) => (
                                <div key={h.id} className="relative pl-5">
                                    <div className="absolute -left-[5px] top-1 w-2.5 h-2.5 rounded-full bg-amber-500 ring-4 ring-white dark:ring-slate-900" />
                                    <div className="text-xs">
                                        <div className="font-bold text-slate-800 dark:text-slate-200">{h.status_after}</div>
                                        <p className="text-[11px] text-slate-500 mt-0.5">{h.comment || 'Changement de statut.'}</p>
                                        <div className="text-[10px] text-slate-400 mt-1">
                                            {new Date(h.created_at).toLocaleDateString('fr-FR')} • {h.set_by_user?.name || h.set_by?.name || 'Système'}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {holdStatus && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
                    <form onSubmit={submitHoldRequest} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
                        <div><h3 className="text-lg font-black text-slate-900 dark:text-white">{holdStatus === 'RÉSOLU' ? 'Proposer la résolution' : holdStatus === 'EN PAUSE' ? 'Proposer une pause' : 'Proposer une attente'}</h3><p className="mt-1 text-xs text-slate-500">Cette proposition sera soumise au Chef de Service ; le statut officiel reste EN COURS jusqu’à sa décision.</p></div>
                        <textarea autoFocus required minLength={5} value={holdReason} onChange={(e) => setHoldReason(e.target.value)} rows={4} placeholder={holdStatus === 'RÉSOLU' ? 'Rapport technique et travaux réalisés.' : holdStatus === 'EN PAUSE' ? 'Ex. En attente d’une pièce de remplacement.' : 'Ex. En attente d’informations complémentaires.'} className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
                        <div className="flex gap-3"><button type="button" onClick={() => { setHoldStatus(null); setHoldReason(''); }} className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold">Annuler</button><button disabled={actionLoading || !holdReason.trim()} className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white disabled:opacity-50">{actionLoading ? 'Envoi…' : 'Envoyer la proposition'}</button></div>
                    </form>
                </div>
            )}
        </div>
    );
}
