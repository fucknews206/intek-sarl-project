import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    Search,
    ChevronLeft,
    ChevronRight,
    Loader2,
    MapPin,
    Plus,
    Filter,
    X,
    RefreshCw,
    Clock,
    Wrench,
    CheckCircle2,
    Circle,
    ArrowUpRight
} from 'lucide-react';
import api from '../lib/api';
import SlaCountdown from '../components/SlaCountdown';

const STATUS_META: Record<string, { label: string; dot: string; badge: string }> = {
    'NOUVEAU':              { label: 'NOUVEAU',              dot: 'bg-blue-800', badge: 'bg-blue-100 text-blue-800 border-blue-200' },
    'EN COURS':             { label: 'EN COURS',             dot: 'bg-violet-500', badge: 'bg-violet-100 text-violet-700 border-violet-200' },
    'EN ATTENTE':           { label: 'EN ATTENTE',           dot: 'bg-yellow-500', badge: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    'EN PAUSE':             { label: 'EN PAUSE',             dot: 'bg-blue-500', badge: 'bg-blue-100 text-blue-700 border-blue-200' },
    'RÉSOLU':               { label: 'RÉSOLU',               dot: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    'FERMÉ':                { label: 'FERMÉ',                dot: 'bg-slate-700', badge: 'bg-slate-200 text-slate-700 border-slate-300' },
    'Diagnostic terminé':   { label: 'Diag. Terminé',        dot: 'bg-teal-500',    badge: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950/30 dark:text-teal-400' },
    'En attente du client': { label: 'Attente Client',       dot: 'bg-rose-500',    badge: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400' },
    'Réparation en cours':  { label: 'Réparation',           dot: 'bg-purple-500',  badge: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:text-purple-400' },
    'Réparation terminée':  { label: 'Réparation Terminée',  dot: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400' },
    'Validé':               { label: 'Validé',               dot: 'bg-emerald-600', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300' },
    'Fermé':                { label: 'Clôturé',              dot: 'bg-slate-400',   badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700' },
};

const PRIORITY_META: Record<string, { label: string; cls: string }> = {
    'Normale':  { label: 'Normale',  cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
    'Haute':    { label: 'Haute',    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400' },
    'Critique': { label: 'Critique', cls: 'bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400 font-black' },
};

export default function TicketList() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const [tickets, setTickets] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [showFilters, setShowFilters] = useState(false);

    const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
    const [statusFilter, setStatusFilter] = useState('');
    const [priorityFilter, setPriorityFilter] = useState('');
    const [cityFilter, setCityFilter] = useState('');

    const fetchTickets = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            params.append('page', String(page));
            if (searchTerm)     params.append('search', searchTerm);
            if (statusFilter)   params.append('status', statusFilter);
            if (priorityFilter) params.append('priority', priorityFilter);
            if (cityFilter)     params.append('city', cityFilter);

            const res = await api.get(`/tickets?${params}`);
            setTickets(res.data.data || []);
            setLastPage(res.data.last_page || 1);
            setTotal(res.data.total || 0);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [page, searchTerm, statusFilter, priorityFilter, cityFilter]);

    useEffect(() => { fetchTickets(); }, [page, statusFilter, priorityFilter, cityFilter]);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setPage(1);
        fetchTickets();
    };

    const clearFilters = () => {
        setStatusFilter('');
        setPriorityFilter('');
        setCityFilter('');
        setSearchTerm('');
        setPage(1);
    };

    const hasActiveFilters = statusFilter || priorityFilter || cityFilter || searchTerm;

    const statusMeta = (s: string) => STATUS_META[s] || { label: s, dot: 'bg-slate-400', badge: 'bg-slate-100 text-slate-600 border-slate-200' };
    const priorityMeta = (p: string) => PRIORITY_META[p] || { label: p, cls: '' };

    return (
        <div className="space-y-5 animate-fade-slide-up">
            {/* Page header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">Registre des Tickets SAV</h2>
                    <p className="text-sm text-slate-400 dark:text-slate-500 mt-0.5">
                        {total > 0 ? `${total} ticket${total > 1 ? 's' : ''} au total` : 'Chargement…'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={fetchTickets}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Rafraîchir"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                        onClick={() => setShowFilters(v => !v)}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-bold transition-all ${
                            showFilters || hasActiveFilters
                                ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950/30 dark:border-amber-700 dark:text-amber-400'
                                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                    >
                        <Filter className="w-4 h-4" />
                        Filtres
                        {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-amber-500 ml-0.5" />}
                    </button>
                    <Link
                        to="/tickets/create"
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-lg shadow-amber-500/20 transition-all hover:scale-[1.02]"
                    >
                        <Plus className="w-4 h-4" /> Nouveau
                    </Link>
                </div>
            </div>

            {/* Search + Filters panel */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                <form onSubmit={handleSearch} className="flex items-center gap-3 px-4 py-3">
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        placeholder="Rechercher par N° ticket, client, modèle, N° de série, téléphone…"
                        className="flex-1 bg-transparent text-sm text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
                    />
                    {searchTerm && (
                        <button type="button" onClick={() => { setSearchTerm(''); setPage(1); fetchTickets(); }}>
                            <X className="w-4 h-4 text-slate-400 hover:text-slate-600" />
                        </button>
                    )}
                    <button
                        type="submit"
                        className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0"
                    >
                        Rechercher
                    </button>
                </form>

                {/* Expandable filter row */}
                {showFilters && (
                    <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center gap-3">
                        <select
                            value={statusFilter}
                            onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-amber-500"
                        >
                            <option value="">Tous les statuts</option>
                            {Object.keys(STATUS_META).map(s => (
                                <option key={s} value={s}>{STATUS_META[s].label}</option>
                            ))}
                        </select>

                        <select
                            value={priorityFilter}
                            onChange={e => { setPriorityFilter(e.target.value); setPage(1); }}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-amber-500"
                        >
                            <option value="">Toutes priorités</option>
                            <option value="Normale">Normale</option>
                            <option value="Haute">Haute</option>
                            <option value="Critique">Critique</option>
                        </select>

                        <select
                            value={cityFilter}
                            onChange={e => { setCityFilter(e.target.value); setPage(1); }}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-amber-500"
                        >
                            <option value="">Toutes les villes</option>
                            <option value="Yaoundé">Yaoundé (Siège)</option>
                            <option value="Douala">Douala (Agence)</option>
                        </select>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
                            >
                                <X className="w-3.5 h-3.5" /> Réinitialiser
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Tickets Table */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex h-60 items-center justify-center gap-3 text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                        <span className="text-sm font-medium">Chargement des tickets…</span>
                    </div>
                ) : tickets.length === 0 ? (
                    <div className="flex flex-col h-60 items-center justify-center gap-3 text-slate-400">
                        <Circle className="w-12 h-12 opacity-20" />
                        <p className="text-sm font-semibold">Aucun ticket correspondant aux filtres</p>
                        {hasActiveFilters && (
                            <button onClick={clearFilters} className="text-xs font-bold text-amber-600 hover:underline">
                                Effacer les filtres
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-slate-100 dark:border-slate-800">
                                    <th className="px-5 py-3.5 text-[11px] font-black uppercase tracking-wider text-slate-400">N° Ticket</th>
                                    <th className="px-5 py-3.5 text-[11px] font-black uppercase tracking-wider text-slate-400">Client</th>
                                    <th className="px-5 py-3.5 text-[11px] font-black uppercase tracking-wider text-slate-400">Appareil(s)</th>
                                    <th className="px-5 py-3.5 text-[11px] font-black uppercase tracking-wider text-slate-400">Priorité</th>
                                    <th className="px-5 py-3.5 text-[11px] font-black uppercase tracking-wider text-slate-400">Statut</th>
                                    <th className="px-5 py-3.5 text-[11px] font-black uppercase tracking-wider text-slate-400 text-right">SLA</th>
                                    <th className="px-5 py-3.5 text-[11px] font-black uppercase tracking-wider text-slate-400 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tickets.map((tkt, idx) => {
                                    const sm = statusMeta(tkt.current_status);
                                    const pm = priorityMeta(tkt.priority);
                                    return (
                                        <tr
                                            key={tkt.id}
                                            className="border-b border-slate-50 dark:border-slate-800/60 hover:bg-amber-50/40 dark:hover:bg-slate-800/30 transition-colors group"
                                            style={{ animationDelay: `${idx * 30}ms` }}
                                        >
                                            {/* Ticket Number */}
                                            <td className="px-5 py-4">
                                                <Link
                                                    to={`/tickets/${tkt.id}`}
                                                    className="flex items-center gap-2 group/link"
                                                >
                                                    <span className={`w-2 h-2 rounded-full shrink-0 ${sm.dot}`} />
                                                    <span className="font-mono font-black text-sm text-slate-800 dark:text-slate-100 group-hover/link:text-amber-600 transition-colors">
                                                        {tkt.ticket_number}
                                                    </span>
                                                </Link>
                                                <span className="text-[10px] text-slate-400 ml-4 font-mono">
                                                    {tkt.deposit_number || '—'}
                                                </span>
                                            </td>

                                            {/* Client */}
                                            <td className="px-5 py-4">
                                                <div className="font-semibold text-sm text-slate-800 dark:text-slate-200">{tkt.client?.name}</div>
                                                <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
                                                    <MapPin className="w-2.5 h-2.5" />
                                                    {tkt.client?.city}
                                                    {tkt.client?.phone_primary && (
                                                        <span className="ml-2 font-mono">{tkt.client.phone_primary}</span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Devices */}
                                            <td className="px-5 py-4 max-w-[200px]">
                                                {(tkt.devices || []).slice(0, 2).map((dev: any, i: number) => (
                                                    <div key={i} className="truncate">
                                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{dev.category}</span>
                                                        <span className="text-[11px] text-slate-400 ml-1">{dev.brand} {dev.model}</span>
                                                    </div>
                                                ))}
                                                {(tkt.devices || []).length > 2 && (
                                                    <span className="text-[10px] text-slate-400">+{tkt.devices.length - 2} autre(s)</span>
                                                )}
                                            </td>

                                            {/* Priority */}
                                            <td className="px-5 py-4">
                                                <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${pm.cls}`}>
                                                    {pm.label}
                                                </span>
                                            </td>

                                            {/* Status */}
                                            <td className="px-5 py-4">
                                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${sm.badge}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${sm.dot}`} />
                                                    {sm.label}
                                                </span>
                                            </td>

                                            {/* SLA */}
                                            <td className="px-5 py-4 text-right">
                                                <SlaCountdown sla={tkt.sla} depositDate={tkt.deposit_date} compact />
                                            </td>

                                            {/* Action */}
                                            <td className="px-5 py-4 text-right">
                                                <Link
                                                    to={`/tickets/${tkt.id}`}
                                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100 hover:text-amber-700 dark:hover:bg-amber-950/30 dark:hover:text-amber-400 transition-all opacity-0 group-hover:opacity-100"
                                                >
                                                    Voir <ArrowUpRight className="w-3 h-3" />
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pagination */}
                {!loading && lastPage > 1 && (
                    <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-xs text-slate-400 font-medium">
                            Page <strong>{page}</strong> sur <strong>{lastPage}</strong> — {total} ticket{total > 1 ? 's' : ''}
                        </span>
                        <div className="flex gap-1.5">
                            <button
                                disabled={page === 1}
                                onClick={() => setPage(p => p - 1)}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            {Array.from({ length: Math.min(lastPage, 7) }, (_, i) => i + 1).map(p => (
                                <button
                                    key={p}
                                    onClick={() => setPage(p)}
                                    className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                        p === page
                                            ? 'bg-amber-600 text-white shadow-md shadow-amber-500/20'
                                            : 'border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {p}
                                </button>
                            ))}
                            <button
                                disabled={page === lastPage}
                                onClick={() => setPage(p => p + 1)}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
