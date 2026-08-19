import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
    Crown, 
    Users, 
    Clock, 
    AlertTriangle, 
    CheckCircle2, 
    TrendingUp, 
    Sparkles, 
    Wrench, 
    ArrowUpRight, 
    ShieldAlert, 
    Bot, 
    UserCheck,
    Search,
    ChevronRight,
    Award,
    UserPlus,
    X
} from 'lucide-react';
import api from '../../lib/api';
import SlaCountdown from '../../components/SlaCountdown';
import { announceEvent } from '../../lib/notificationEngine';

export default function ChefDashboard() {
    const navigate = useNavigate();
    const [tickets, setTickets] = useState<any[]>([]);
    const [techniciansMetrics, setTechniciansMetrics] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // Recommendation Modal State
    const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
    const [recommendations, setRecommendations] = useState<any[]>([]);
    const [loadingRecs, setLoadingRecs] = useState(false);
    const [assigningTechId, setAssigningTechId] = useState<number | null>(null);
    const [showTechnicianForm, setShowTechnicianForm] = useState(false);
    const [techForm, setTechForm] = useState({ name: '', email: '', password: '', skills: [] as string[], competence_level: 'Junior' });
    const [creatingTech, setCreatingTech] = useState(false);
    const [editingTechId, setEditingTechId] = useState<number | null>(null);
    const [selectedSpecialty, setSelectedSpecialty] = useState('');
    const deviceCategories = ['Imprimante', 'Régulateur de tension', 'Serveur', 'Unité centrale', 'Photocopieur', 'Scanner', 'Onduleur', 'Caméra de surveillance', 'Climatiseur', 'Groupe électrogène'];

    useEffect(() => {
        loadChefData(true);
        const syncDashboard = () => loadChefData(false);
        window.addEventListener('grid:ticket-updated', syncDashboard);
        return () => window.removeEventListener('grid:ticket-updated', syncDashboard);
    }, []);

    const loadChefData = async (showLoading = false) => {
        if (showLoading) setLoading(true);
        try {
            const [ticketsRes, metricsRes] = await Promise.all([
                api.get('/tickets'),
                api.get('/technicians/metrics')
            ]);
            setTickets(ticketsRes.data.data || ticketsRes.data || []);
            setTechniciansMetrics(metricsRes.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            if (showLoading) setLoading(false);
        }
    };

    const handleFetchRecommendations = async (ticket: any) => {
        setSelectedTicket(ticket);
        setLoadingRecs(true);
        try {
            const res = await api.get(`/tickets/${ticket.id}/recommendations`);
            setRecommendations(res.data.recommendations || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoadingRecs(false);
        }
    };

    const handleAssignTechnician = async (techId: number) => {
        if (!selectedTicket) return;
        setAssigningTechId(techId);
        try {
            await api.post(`/tickets/${selectedTicket.id}/assign`, {
                technician_id: techId
            });
            announceEvent(`Ticket ${selectedTicket.ticket_number} affecté avec succès.`, 'success');
            setSelectedTicket(null);
            loadChefData();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Erreur lors de l’affectation du technicien.');
        } finally {
            setAssigningTechId(null);
        }
    };

    const handleCreateTechnician = async (event: React.FormEvent) => {
        event.preventDefault();
        setCreatingTech(true);
        try {
            const payload = {
                name: techForm.name,
                email: techForm.email,
                password: techForm.password,
                skills: techForm.skills,
                competence_level: techForm.competence_level,
            };
            if (editingTechId) {
                if (!payload.password) delete (payload as Partial<typeof payload>).password;
                await api.put(`/technicians/${editingTechId}`, payload);
                announceEvent(`Le compte du technicien ${techForm.name} a été modifié.`, 'success');
            } else {
                await api.post('/technicians', payload);
                announceEvent(`Le technicien ${techForm.name} a été créé.`, 'success');
            }
            setTechForm({ name: '', email: '', password: '', skills: [], competence_level: 'Junior' });
            setSelectedSpecialty('');
            setEditingTechId(null);
            setShowTechnicianForm(false);
            loadChefData();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Création du technicien impossible.');
        } finally { setCreatingTech(false); }
    };

    const openEditTechnician = (tech: any) => {
        setEditingTechId(tech.id);
        setTechForm({ name: tech.name, email: tech.email, password: '', skills: tech.skills || [], competence_level: tech.competence_level || 'Junior' });
        setSelectedSpecialty('');
        setShowTechnicianForm(true);
    };

    const newUnassignedTickets = tickets.filter(t => t.current_status === 'NOUVEAU');
    const urgentLateTickets = tickets.filter(t => {
        if (['FERMÉ'].includes(t.current_status)) return false;
        if (!t.deposit_date) return false;
        const deposit = new Date(t.deposit_date).getTime();
        const elapsed = (Date.now() - deposit) / (1000 * 60 * 60);
        return elapsed > 48; // Overdue SLA
    });

    const activeTicketsCount = tickets.filter(t => t.current_status !== 'FERMÉ').length;
    const availableTechs = techniciansMetrics.filter(t => t.status_label === 'Disponible' || t.status_label === 'Actif').length;

    const pendingAssignmentMessage = () => {
        const ticketNumbers = newUnassignedTickets.slice(0, 3).map(ticket => ticket.ticket_number).join(', ');
        const suffix = newUnassignedTickets.length > 3 ? `, et ${newUnassignedTickets.length - 3} autre(s)` : '';
        return `Chef de service, le${newUnassignedTickets.length > 1 ? 's' : ''} ticket${newUnassignedTickets.length > 1 ? 's' : ''} numéro ${ticketNumbers}${suffix} ${newUnassignedTickets.length > 1 ? 'sont' : 'est'} en attente d’assignation.`;
    };

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-500"></div>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            {/* Command Center Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-800/40 p-8 text-white shadow-2xl">
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-xs font-bold text-indigo-300 mb-3 backdrop-blur-md">
                            <Crown className="w-3.5 h-3.5 text-indigo-400" /> Centre de Commandement & Supervision SAV — Thème Bleu Nuit
                        </div>
                        <h2 className="text-3xl font-black tracking-tight">Supervision des Interventions & SLA</h2>
                        <p className="mt-2 text-indigo-200/80 text-sm max-w-2xl">
                            Pilotez la charge de l'équipe technique, affectez intelligemment les dépôts grâce à la recommandation IA et surveillez les dépassements de SLA en temps réel.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <button onClick={() => setShowTechnicianForm(true)} className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-black text-white shadow-lg hover:bg-emerald-400">
                            <UserPlus className="w-4 h-4" /> Créer un technicien
                        </button>
                        <div className="px-4 py-3 rounded-2xl bg-indigo-950/80 border border-indigo-800/60 text-center">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Taux de Respect SLA Global</span>
                            <span className="text-2xl font-black text-emerald-400">94.2%</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Metrics Overview Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Tickets Actifs en Atelier</p>
                        <h3 className="text-3xl font-black text-indigo-400 mt-2">{activeTicketsCount}</h3>
                    </div>
                    <div className="p-3 bg-indigo-500/20 text-indigo-400 rounded-2xl">
                        <Wrench className="w-6 h-6" />
                    </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Nouveaux Non Assignés</p>
                        <h3 className="text-3xl font-black text-amber-400 mt-2">{newUnassignedTickets.length}</h3>
                    </div>
                    <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl">
                        <Bot className="w-6 h-6" />
                    </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Dépassements SLA (Retards)</p>
                        <h3 className="text-3xl font-black text-red-400 mt-2">{urgentLateTickets.length}</h3>
                    </div>
                    <div className="p-3 bg-red-500/20 text-red-400 rounded-2xl">
                        <ShieldAlert className="w-6 h-6" />
                    </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Techniciens Disponibles</p>
                        <h3 className="text-3xl font-black text-emerald-400 mt-2">{availableTechs} / {techniciansMetrics.length}</h3>
                    </div>
                    <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-2xl">
                        <Users className="w-6 h-6" />
                    </div>
                </div>
            </div>

            {/* Urgent Unassigned Tickets (AI Assignment Panel) */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            <Bot className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                Attribution Intelligente des Nouveaux Tickets ({newUnassignedTickets.length})
                            </h3>
                            <p className="text-xs text-slate-400">Cliquez sur un ticket pour obtenir la recommandation du meilleur technicien selon la charge et les compétences.</p>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {newUnassignedTickets.map((tkt) => {
                        const device = tkt.devices?.[0];
                        return (
                            <div
                                key={tkt.id}
                                className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-indigo-500/60 transition-all space-y-3 relative group"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="font-mono font-black text-amber-400 text-sm">
                                        {tkt.ticket_number}
                                    </span>
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300">
                                        {tkt.priority || 'Normale'}
                                    </span>
                                </div>

                                <div className="text-xs text-slate-300 space-y-1">
                                    <p className="font-bold text-white">{tkt.client?.name}</p>
                                    <p className="text-slate-400">
                                        {device ? `${device.category} ${device.brand} ${device.model}` : 'Équipement non spécifié'}
                                    </p>
                                    <p className="text-[11px] text-slate-400 italic line-clamp-2">
                                        {device?.defect_description || 'Pas de description'}
                                    </p>
                                </div>

                                <button
                                    onClick={() => handleFetchRecommendations(tkt)}
                                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                                >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Obtenir Recommandation IA & Affecter
                                </button>
                            </div>
                        );
                    })}

                    {newUnassignedTickets.length === 0 && (
                        <div className="col-span-3 py-10 text-center text-slate-500">
                            Tous les nouveaux tickets ont déjà été affectés à l'équipe technique.
                        </div>
                    )}
                </div>
            </div>

            {/* Technicians Performance & Workload Ranking Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                            <Award className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white">Classement & Charge de Travail des Techniciens</h3>
                            <p className="text-xs text-slate-400">Suivi individualisé des compétences, tickets actifs et taux d'efficacité SLA.</p>
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-white">
                        <thead>
                            <tr className="border-b border-slate-800 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                                <th className="pb-3">Rang</th>
                                <th className="pb-3">Technicien</th>
                                <th className="pb-3">Spécialités</th>
                                <th className="pb-3">Charge Active</th>
                                <th className="pb-3">Respect SLA</th>
                                <th className="pb-3">Temps Moyen</th>
                                <th className="pb-3 text-right">Statut</th>
                                <th className="pb-3 text-right">Compte</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 text-xs">
                            {techniciansMetrics.map((tech) => (
                                <tr key={tech.id} className="hover:bg-slate-800/40 transition-colors">
                                    <td className="py-4 font-black text-slate-400">
                                        {tech.rank === 1 ? (
                                            <span className="px-2 py-1 rounded bg-amber-500/20 text-amber-400 font-bold">🥇 #1</span>
                                        ) : tech.rank === 2 ? (
                                            <span className="px-2 py-1 rounded bg-slate-300/20 text-slate-300 font-bold">🥈 #2</span>
                                        ) : tech.rank === 3 ? (
                                            <span className="px-2 py-1 rounded bg-amber-700/20 text-amber-600 font-bold">🥉 #3</span>
                                        ) : (
                                            `#${tech.rank}`
                                        )}
                                    </td>
                                    <td className="py-4 font-bold text-white">
                                        <div className="flex items-center gap-2">
                                            <UserCheck className="w-4 h-4 text-indigo-400 shrink-0" />
                                            <div>
                                                <div>{tech.name}</div>
                                                <div className="text-[10px] text-slate-400 font-normal">{tech.email}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="py-4">
                                        <div className="flex flex-wrap gap-1">
                                            {tech.skills?.map((s: string, idx: number) => (
                                                <span key={idx} className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-indigo-300 font-semibold border border-indigo-500/20">
                                                    {s}
                                                </span>
                                            ))}
                                            {(!tech.skills || tech.skills.length === 0) && <span className="text-slate-500 italic">Polyvalent</span>}
                                        </div>
                                    </td>
                                    <td className="py-4">
                                        <div className="space-y-1 max-w-[140px]">
                                            <div className="flex justify-between text-[11px] font-bold">
                                                <span>{tech.open_tickets} tickets</span>
                                                <span className="text-slate-400">{tech.workload_percentage}%</span>
                                            </div>
                                            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full ${tech.workload_percentage > 80 ? 'bg-red-500' : tech.workload_percentage > 50 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                                    style={{ width: `${tech.workload_percentage}%` }}
                                                />
                                            </div>
                                        </div>
                                    </td>
                                    <td className="py-4 font-black text-emerald-400">
                                        {tech.sla_rate}%
                                    </td>
                                    <td className="py-4 font-mono text-slate-300">
                                        {tech.average_repair_formatted}
                                    </td>
                                    <td className="py-4 text-right">
                                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${tech.status_label === 'Disponible' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : tech.status_label === 'Surchargé' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'}`}>
                                            {tech.status_label}
                                        </span>
                                    </td>
                                    <td className="py-4 text-right"><button onClick={() => openEditTechnician(tech)} className="rounded-lg bg-indigo-500/20 px-2.5 py-1.5 text-[10px] font-bold text-indigo-300 hover:bg-indigo-500/30">Modifier</button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Smart Recommendation Dialog Modal */}
            {showTechnicianForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
                <form onSubmit={handleCreateTechnician} className="w-full max-w-md space-y-4 rounded-3xl border border-emerald-500/40 bg-slate-900 p-6 text-white shadow-2xl">
                    <div className="flex items-center justify-between"><h3 className="text-lg font-black">Créer un technicien</h3><button type="button" onClick={() => setShowTechnicianForm(false)}><X className="w-5 h-5" /></button></div>
                    <input required value={techForm.name} onChange={e => setTechForm({ ...techForm, name: e.target.value })} placeholder="Nom complet" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm" />
                    <input required type="email" value={techForm.email} onChange={e => setTechForm({ ...techForm, email: e.target.value })} placeholder="E-mail professionnel" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm" />
                    <input required minLength={8} type="password" value={techForm.password} onChange={e => setTechForm({ ...techForm, password: e.target.value })} placeholder="Mot de passe (8 caractères minimum)" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm" />
                    <div><label className="mb-2 block text-xs font-bold text-slate-300">Spécialités / appareils pris en charge</label><div className="flex gap-2"><select value={selectedSpecialty} onChange={e => setSelectedSpecialty(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm"><option value="">Choisir un appareil…</option>{deviceCategories.map(category => <option key={category} value={category}>{category}</option>)}</select><button type="button" onClick={() => { if (selectedSpecialty && !techForm.skills.includes(selectedSpecialty)) { setTechForm({ ...techForm, skills: [...techForm.skills, selectedSpecialty] }); setSelectedSpecialty(''); } }} className="rounded-xl bg-indigo-600 px-4 text-xs font-black hover:bg-indigo-500">Ajouter</button></div><div className="mt-2 flex flex-wrap gap-2">{techForm.skills.map(skill => <button type="button" key={skill} onClick={() => setTechForm({ ...techForm, skills: techForm.skills.filter(item => item !== skill) })} className="rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-bold text-indigo-200 hover:bg-red-500/30" title="Retirer cette spécialité">{skill} ×</button>)}</div></div>
                    <div className="grid grid-cols-2 gap-3"><select value={techForm.competence_level} onChange={e => setTechForm({ ...techForm, competence_level: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm"><option value="Junior">Junior</option><option value="Intermédiaire">Intermédiaire</option><option value="Senior">Senior</option></select></div>
                    <button disabled={creatingTech} className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-black hover:bg-emerald-400 disabled:opacity-60">{creatingTech ? 'Enregistrement…' : editingTechId ? 'Enregistrer les modifications' : 'Créer le technicien'}</button>
                </form>
            </div>}

            {selectedTicket && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
                    <div className="bg-slate-900 border border-indigo-500/40 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-6 text-white animate-in zoom-in-95">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                            <div className="flex items-center gap-2">
                                <Bot className="w-5 h-5 text-indigo-400" />
                                <h3 className="text-lg font-bold text-white">Recommandation d'Affectation IA</h3>
                            </div>
                            <button
                                onClick={() => setSelectedTicket(null)}
                                className="p-1 rounded-lg text-slate-400 hover:text-white"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                            <p className="text-slate-400">Pour le ticket : <strong className="text-amber-400 font-mono">{selectedTicket.ticket_number}</strong> — Client : <strong className="text-white">{selectedTicket.client?.name}</strong></p>
                            <p className="text-slate-300">Appareil : <strong>{selectedTicket.devices?.[0]?.category} {selectedTicket.devices?.[0]?.brand} {selectedTicket.devices?.[0]?.model}</strong></p>
                        </div>

                        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                            {loadingRecs && (
                                <div className="py-8 text-center text-slate-400">
                                    Calcul des algorithmes de recommandation...
                                </div>
                            )}

                            {!loadingRecs && recommendations.map((rec: any, idx: number) => (
                                <div
                                    key={idx}
                                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 hover:border-indigo-500 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all"
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-sm text-white">{rec.technician?.user?.name}</span>
                                            <span className="px-2 py-0.5 rounded text-[10px] font-black bg-indigo-500/20 text-indigo-300">
                                                Score : {rec.score} pts
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-slate-400 space-y-0.5">
                                            <p>Charge : {rec.open_tickets} ticket(s) actif(s) — Taux d'Efficacité : {rec.success_rate}%</p>
                                            {rec.reasons && rec.reasons.length > 0 && (
                                                <p className="text-emerald-400 font-semibold">✓ {rec.reasons.join(' • ')}</p>
                                            )}
                                        </div>
                                    </div>

                                    <button
                                        disabled={assigningTechId === rec.technician?.id}
                                        onClick={() => handleAssignTechnician(rec.technician?.id)}
                                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 font-bold text-xs text-white shrink-0 shadow-md cursor-pointer disabled:opacity-50"
                                    >
                                        {assigningTechId === rec.technician?.id ? 'Affectation...' : 'Affecter'}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
