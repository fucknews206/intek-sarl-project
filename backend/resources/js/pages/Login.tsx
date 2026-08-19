import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, ShieldCheck, User, Wrench, Crown, UserCheck } from 'lucide-react';
import api, { setStoredAuth } from '../lib/api';
import { getAudioContext, unlockVoiceNotifications } from '../lib/notificationEngine';

export default function Login() {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        // The login click is a browser-approved user gesture. Unlock audio here
        // so the notification waiting on the dashboard can play immediately.
        getAudioContext();
        unlockVoiceNotifications();
        setError(null);
        setLoading(true);

        try {
            const res = await api.post('/login', { email, password });
            const { token, user } = res.data;
            
            // Stockage isolé par onglet via sessionStorage (avec option persistent)
            setStoredAuth(token, user, rememberMe);
            
            navigate('/dashboard');
        } catch (err: any) {
            if (err.response && err.response.data && err.response.data.message) {
                setError(err.response.data.message);
            } else {
                setError('Une erreur est survenue lors de la connexion.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleQuickLogin = (roleEmail: string, rolePass: string) => {
        setEmail(roleEmail);
        setPassword(rolePass);
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-4 relative overflow-auto">
            {/* Ambient Background Glows */}
            <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border-x-2 border-blue-500/80 border-y-4 border-cyan-300 bg-slate-900/95 p-6 shadow-2xl shadow-cyan-950/60 ring-1 ring-blue-400/60 backdrop-blur-xl space-y-5 md:p-7">
                {/* Brand Header */}
                <div className="text-center">
                    <div className="flex h-20 items-center justify-center overflow-visible">
                        <img
                            src="/images/grid-logo.svg"
                            alt="GRID"
                            className="h-20 w-auto scale-125 object-contain"
                        />
                    </div>

                </div>

                {/* Quick Role Selection Chips for Instant Multi-Tab Testing */}
                <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 text-center">
                        Accédez à votre espace de travail par rôle (Multi-Onglets)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => handleQuickLogin('ads@sav.local', 'Ads@2026')}
                            className="flex items-center gap-2 p-2 rounded-xl border border-amber-500/30 bg-amber-950/20 hover:bg-amber-950/40 text-amber-300 text-xs font-bold transition-all text-left"
                        >
                            <UserCheck className="w-4 h-4 text-amber-400 shrink-0" />
                            <div>
                                <div>Agent ADS</div>
                                <div className="text-[10px] text-slate-400 font-normal">Accueil Client</div>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleQuickLogin('chef@sav.local', 'Chef@2026')}
                            className="flex items-center gap-2 p-2 rounded-xl border border-indigo-500/30 bg-indigo-950/20 hover:bg-indigo-950/40 text-indigo-300 text-xs font-bold transition-all text-left"
                        >
                            <Crown className="w-4 h-4 text-indigo-400 shrink-0" />
                            <div>
                                <div>Chef de Service</div>
                                <div className="text-[10px] text-slate-400 font-normal">Supervision IA</div>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleQuickLogin('tech1@sav.local', 'Tech@2026')}
                            className="flex items-center gap-2 p-2 rounded-xl border border-emerald-500/30 bg-emerald-950/20 hover:bg-emerald-950/40 text-emerald-300 text-xs font-bold transition-all text-left"
                        >
                            <Wrench className="w-4 h-4 text-emerald-400 shrink-0" />
                            <div>
                                <div>Technicien</div>
                                <div className="text-[10px] text-slate-400 font-normal">Établi Atelier</div>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleQuickLogin('admin@sav.local', 'Admin@2026')}
                            className="flex items-center gap-2 p-2 rounded-xl border border-red-500/30 bg-red-950/20 hover:bg-red-950/40 text-red-300 text-xs font-bold transition-all text-left"
                        >
                            <ShieldCheck className="w-4 h-4 text-red-400 shrink-0" />
                            <div>
                                <div>Administrateur</div>
                                <div className="text-[10px] text-slate-400 font-normal">Console Système</div>
                            </div>
                        </button>
                    </div>
                </div>

                {error && (
                    <div className="flex items-center gap-2.5 p-4 text-sm text-red-400 bg-red-950/40 border border-red-800/50 rounded-xl">
                        <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3.5">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                            Adresse Email
                        </label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="nom@sav.local"
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition-all text-slate-100 text-sm"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                            Mot de passe
                        </label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            placeholder="••••••••"
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition-all text-slate-100 text-sm"
                        />
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400">
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 bg-slate-950 border-slate-700 accent-amber-500"
                            />
                            Garder la session active (Persistent)
                        </label>
                        <span className="text-[11px] text-amber-400/80 italic">Onglet isolé par défaut</span>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-black text-sm uppercase tracking-wider rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Authentification en cours...
                            </>
                        ) : (
                            'Se Connecter à la Plateforme'
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}



https://github.com/fucknews206/intek-sarl-project.git