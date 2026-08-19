import React, { useState, useEffect } from 'react';
import { 
    Users, 
    Shield, 
    Plus, 
    Loader2, 
    AlertCircle,
    UserCheck,
    Terminal,
    Key,
    UserPlus,
    Activity,
    Search,
    ShieldAlert,
    Wrench,
    Crown,
    CheckCircle2,
    Pencil,
    Trash2
} from 'lucide-react';
import api from '../lib/api';

const ROLE_BADGES: Record<string, { label: string; cls: string }> = {
    'Administrateur': { label: 'Administrateur', cls: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300 border-red-200' },
    'Chef de Service': { label: 'Chef de Service', cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200' },
    'Technicien': { label: 'Technicien', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200' },
    'ADS': { label: 'Agent ADS', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200' },
};

export default function UserManagement() {
    const [users, setUsers] = useState<any[]>([]);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<'users' | 'logs'>('users');
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [logSearch, setLogSearch] = useState('');
    
    // User Creation form states
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState<'Administrateur' | 'ADS' | 'Chef de Service' | 'Technicien'>('ADS');
    const [skills, setSkills] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);

    const categories = ['Ordinateur', 'Imprimante', 'Écran', 'Serveur', 'Onduleur', 'Switch/Routeur', 'Téléphone/Tablette', 'Autre'];

    const apiErrorMessage = (err: any, fallback: string) => {
        if (!err.response) return 'Impossible de joindre le serveur. Vérifiez la connexion MySQL.';
        const errors = err.response.data?.errors;
        if (errors) return Object.values(errors).flat().join(' ');
        return err.response.data?.message || fallback;
    };

    const fetchData = async () => {
        setLoading(true);
        setLoadError(null);
        try {
            if (activeTab === 'users') {
                const res = await api.get('/users');
                setUsers(res.data || []);
            } else {
                const res = await api.get('/audit-logs');
                setAuditLogs(res.data.data || []);
            }
        } catch (err: any) {
            console.error(err);
            setLoadError(apiErrorMessage(err, 'Erreur de chargement.'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [activeTab]);

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSuccess(null);
        setCreating(true);

        try {
            await api.post('/users', {
                name,
                email,
                password,
                role,
                skills: role === 'Technicien' ? skills : []
            });
            setSuccess(`Utilisateur ${name} créé avec succès.`);
            setName('');
            setEmail('');
            setPassword('');
            setRole('ADS');
            setSkills([]);
            fetchData();
        } catch (err: any) {
            setError(apiErrorMessage(err, "Erreur lors de la création de l'utilisateur."));
        } finally {
            setCreating(false);
        }
    };

    const handleSkillCheck = (cat: string) => {
        setSkills(prev => prev.includes(cat) ? prev.filter(s => s !== cat) : [...prev, cat]);
    };

    const handleEditUser = async (usr: any) => {
        const nameValue = window.prompt('Nom complet', usr.name);
        if (nameValue === null) return;
        const emailValue = window.prompt('E-mail', usr.email);
        if (emailValue === null) return;
        const currentRole = usr.roles?.[0]?.name || 'ADS';
        const roleValue = window.prompt('Rôle : Administrateur, ADS, Chef de Service ou Technicien', currentRole);
        if (!roleValue) return;
        try {
            await api.put(`/users/${usr.id}`, { name: nameValue, email: emailValue, role: roleValue, is_active: usr.is_active !== false });
            fetchData();
        } catch (err: any) { setError(apiErrorMessage(err, 'Modification impossible.')); }
    };

    const handleDeleteUser = async (usr: any) => {
        if (!window.confirm(`Supprimer définitivement le compte ${usr.email} ?`)) return;
        try { await api.delete(`/users/${usr.id}`); fetchData(); }
        catch (err: any) { setError(apiErrorMessage(err, 'Suppression impossible.')); }
    };

    const handleToggleActive = async (usr: any) => {
        const roleValue = usr.roles?.[0]?.name || 'ADS';
        try {
            await api.put(`/users/${usr.id}`, { name: usr.name, email: usr.email, role: roleValue, is_active: usr.is_active === false });
            fetchData();
        } catch (err: any) { setError(apiErrorMessage(err, 'Mise à jour impossible.')); }
    };

    const filteredLogs = auditLogs.filter(log => 
        !logSearch || 
        log.user?.name?.toLowerCase().includes(logSearch.toLowerCase()) ||
        log.action?.toLowerCase().includes(logSearch.toLowerCase()) ||
        log.description?.toLowerCase().includes(logSearch.toLowerCase())
    );

    return (
        <div className="space-y-6 animate-fade-slide-up">
            {/* Header Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
                        <Shield className="w-6 h-6 text-red-600 dark:text-red-500" />
                        Console de Sécurité & Habilitations
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">Gestion des comptes agents InTek et audit des actions système</p>
                </div>

                {/* Tabs switcher */}
                <div className="flex bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm shrink-0">
                    <button
                        onClick={() => setActiveTab('users')}
                        className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                            activeTab === 'users'
                                ? 'bg-red-600 text-white shadow-md shadow-red-600/20'
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                    >
                        <Users className="w-4 h-4" />
                        Utilisateurs ({users.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('logs')}
                        className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                            activeTab === 'logs'
                                ? 'bg-red-600 text-white shadow-md shadow-red-600/20'
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                    >
                        <Terminal className="w-4 h-4" />
                        Logs d'Audit
                    </button>
                </div>
            </div>

            {activeTab === 'users' ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* User list */}
                    <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
                        <h3 className="text-base font-black text-slate-900 dark:text-white mb-6 flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                            <Shield className="w-5 h-5 text-red-500" />
                            Comptes Utilisateurs Actifs
                        </h3>

                        {loading ? (
                            <div className="flex h-60 items-center justify-center gap-2 text-slate-400">
                                <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                                <span className="text-sm font-semibold">Chargement des utilisateurs…</span>
                            </div>
                        ) : loadError ? (
                            <div className="flex items-center gap-2 p-4 text-xs text-red-600 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 rounded-2xl">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{loadError}</span>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                                            <th className="pb-3 px-2">Agent</th>
                                            <th className="pb-3 px-2">Email</th>
                                            <th className="pb-3 px-2 text-right">Rôle Déclaré</th>
                                            <th className="pb-3 px-2 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                                        {users.map((usr) => {
                                            const roleName = usr.roles?.[0]?.name || usr.role || 'ADS';
                                            const badge = ROLE_BADGES[roleName] || ROLE_BADGES['ADS'];
                                            return (
                                                <tr key={usr.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                                    <td className="py-3.5 px-2 font-bold text-slate-800 dark:text-slate-100">
                                                        {usr.name}
                                                    </td>
                                                    <td className="py-3.5 px-2 font-mono text-slate-500 dark:text-slate-400">
                                                        {usr.email}
                                                    </td>
                                                    <td className="py-3.5 px-2 text-right">
                                                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black border ${badge.cls}`}>
                                                            {badge.label}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-2 text-right whitespace-nowrap">
                                                        <button onClick={() => handleToggleActive(usr)} className="px-1.5 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-50 rounded-lg" title="Activer ou désactiver">{usr.is_active === false ? 'Activer' : 'Désactiver'}</button>
                                                        <button onClick={() => handleEditUser(usr)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg" title="Modifier"><Pencil className="w-3.5 h-3.5" /></button>
                                                        <button onClick={() => handleDeleteUser(usr)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* Create user form */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="text-base font-black text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                            <UserPlus className="w-5 h-5 text-red-500" />
                            Créer un Compte Agent
                        </h3>

                        {error && (
                            <div className="p-3 text-xs text-red-600 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 rounded-xl flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        {success && (
                            <div className="p-3 text-xs text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 rounded-xl flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{success}</span>
                            </div>
                        )}

                        <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
                            <div className="space-y-1">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Nom Complet</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    required
                                    placeholder="Ex: Paul Mba"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-500"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Email Professionnel</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    placeholder="agent@sav.local"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-500"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Mot de Passe Accès</label>
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    placeholder="••••••••"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-500"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Rôle de Sécurité</label>
                                <select
                                    value={role}
                                    onChange={(e) => setRole(e.target.value as any)}
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-500"
                                >
                                    <option value="ADS">Agent ADS (Réception & Enregistrement)</option>
                                    <option value="Technicien">Technicien Atelier</option>
                                    <option value="Chef de Service">Chef de Service Supervision</option>
                                    <option value="Administrateur">Administrateur Système</option>
                                </select>
                            </div>

                            {role === 'Technicien' && (
                                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Spécialités Techniques</label>
                                    <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-1">
                                        {categories.map((cat) => (
                                            <label key={cat} className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={skills.includes(cat)}
                                                    onChange={() => handleSkillCheck(cat)}
                                                    className="w-3.5 h-3.5 rounded text-red-600 focus:ring-red-500 border-slate-300 accent-red-500"
                                                />
                                                {cat}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={creating}
                                className="w-full py-3 bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-700 hover:to-rose-800 text-white font-black rounded-xl shadow-lg shadow-red-600/20 text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                            >
                                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                                Créer l'Agent InTek
                            </button>
                        </form>
                    </div>
                </div>
            ) : (
                /* Audit logs table */
                <div className="bg-slate-950 text-slate-100 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 font-mono">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
                        <h3 className="text-base font-black text-red-400 flex items-center gap-2">
                            <Terminal className="w-5 h-5 text-red-500" />
                            SYS_AUDIT_LOG_STREAM
                        </h3>
                        <div className="relative">
                            <input
                                type="text"
                                value={logSearch}
                                onChange={e => setLogSearch(e.target.value)}
                                placeholder="Filtrer les logs par utilisateur, action…"
                                className="px-3.5 py-1.5 pl-8 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-red-500"
                            />
                            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex h-60 items-center justify-center gap-2 text-slate-500">
                            <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                            <span className="text-xs">Initialisation du stream d'audit…</span>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-800 text-[10px] font-black uppercase text-slate-500">
                                        <th className="pb-3 px-2">Opérateur</th>
                                        <th className="pb-3 px-2">Action Event</th>
                                        <th className="pb-3 px-2">Description</th>
                                        <th className="pb-3 px-2">IP Client</th>
                                        <th className="pb-3 px-2 text-right">Timestamp</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-900 text-xs">
                                    {filteredLogs.map((log) => (
                                        <tr key={log.id} className="hover:bg-slate-900/60 transition-colors">
                                            <td className="py-3 px-2 font-bold text-slate-200">
                                                {log.user?.name || 'Système'}
                                            </td>
                                            <td className="py-3 px-2 text-red-400 font-bold">
                                                [{log.action}]
                                            </td>
                                            <td className="py-3 px-2 text-slate-400 max-w-xs truncate">
                                                {log.description}
                                            </td>
                                            <td className="py-3 px-2 text-slate-500 text-[11px]">
                                                {log.ip_address}
                                            </td>
                                            <td className="py-3 px-2 text-right text-slate-500 text-[10px]">
                                                {new Date(log.created_at).toLocaleString('fr-FR')}
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredLogs.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="py-12 text-center text-slate-600 text-xs">
                                                Aucune entrée d'audit enregistrée.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
