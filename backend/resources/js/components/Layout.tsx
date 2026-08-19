import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
    LayoutDashboard,
    FilePlus,
    Layers,
    Users,
    LogOut,
    Menu,
    X,
    Sun,
    Moon,
    UserCheck,
    Bell,
    Wrench,
    Crown,
    ShieldCheck,
    ChevronRight,
    Volume2,
    VolumeX,
    Zap
} from 'lucide-react';
import api, { getStoredUser } from '../lib/api';
import { getEcho } from '../lib/echo';
import AccountabilityWatcher from './AccountabilityWatcher';
import { announceEvent, unlockVoiceNotifications, testFrenchVoice } from '../lib/notificationEngine';

interface LayoutProps {
    children: React.ReactNode;
}

const roleConfig: Record<string, {
    icon: React.ElementType;
    label: string;
    gradient: string;
    accent: string;
    navAccent: string;
    sidebarBg: string;
    badgeBg: string;
    badgeText: string;
}> = {
    'ADS': {
        icon: UserCheck,
        label: 'Agent ADS',
        gradient: 'from-blue-600 to-cyan-500',
        accent: '#0ea5e9',
        navAccent: 'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300',
        sidebarBg: 'bg-white dark:bg-slate-900',
        badgeBg: 'bg-blue-100 dark:bg-blue-950/40',
        badgeText: 'text-blue-700 dark:text-blue-300',
    },
    'Chef de Service': {
        icon: Crown,
        label: 'Chef de Service',
        gradient: 'from-indigo-600 to-violet-700',
        accent: '#6366f1',
        navAccent: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400',
        sidebarBg: 'bg-slate-950 dark:bg-slate-950',
        badgeBg: 'bg-indigo-100 dark:bg-indigo-950/40',
        badgeText: 'text-indigo-700 dark:text-indigo-400',
    },
    'Technicien': {
        icon: Wrench,
        label: 'Technicien',
        gradient: 'from-blue-700 to-cyan-500',
        accent: '#22d3ee',
        navAccent: 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-300',
        sidebarBg: 'bg-slate-900 dark:bg-slate-950',
        badgeBg: 'bg-cyan-100 dark:bg-cyan-950/40',
        badgeText: 'text-cyan-800 dark:text-cyan-300',
    },
    'Administrateur': {
        icon: ShieldCheck,
        label: 'Administrateur',
        gradient: 'from-red-600 to-rose-700',
        accent: '#ef4444',
        navAccent: 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400',
        sidebarBg: 'bg-slate-950 dark:bg-slate-950',
        badgeBg: 'bg-red-100 dark:bg-red-950/40',
        badgeText: 'text-red-700 dark:text-red-400',
    },
};

const defaultConfig = roleConfig['ADS'];

export default function Layout({ children }: LayoutProps) {
    const navigate = useNavigate();
    const location = useLocation();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [notifications, setNotifications] = useState<any[]>([]);
    const [notificationOpen, setNotificationOpen] = useState(false);
    const [darkMode, setDarkMode] = useState(() => {
        return localStorage.getItem('theme') === 'dark' ||
            (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    });
    const [audioEnabled, setAudioEnabled] = useState(() =>
        localStorage.getItem('intek_audio_enabled') !== 'false'
    );
    const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
    const [taskAlert, setTaskAlert] = useState<{ title: string; ticketNumber: string; message: string; reminder: boolean } | null>(null);
    const announcedNotificationIds = useRef(new Set<string>());

    const user = getStoredUser();
    const roles: string[] = user?.roles || (user?.role ? [user.role] : []);
    const primaryRole = roles[0] || 'ADS';
    const config = roleConfig[primaryRole] || defaultConfig;
    const RoleIcon = config.icon;

    const isDark = primaryRole === 'Technicien' || primaryRole === 'Chef de Service' || primaryRole === 'Administrateur';
    const isTechnician = roles.includes('Technicien');
    const isChefDeService = roles.includes('Chef de Service');

    const technicianAssignmentMessage = (notification: any) => {
        const ticketNumber = notification?.data?.ticket_number || notification?.data?.ticket_id;
        return ticketNumber
            ? `${user?.name || 'Technicien'}, le ticket numéro ${ticketNumber} vous a été attribué.`
            : notification?.data?.voice_message || notification?.data?.message;
    };

    // `technician_assignment` is used for new records. The title/message checks
    // keep already-created assignment notifications compatible as well.
    const isTechnicianAssignment = (notification: any) => {
        const data = notification?.data || {};
        return data.kind === 'technician_assignment'
            || data.title === 'Nouveau ticket affecté'
            || /vous a été affecté/i.test(`${data.message || ''} ${data.voice_message || ''}`);
    };

    const isChefAssignment = (notification: any) => {
        const data = notification?.data || {};
        return data.kind === 'chef_assignment'
            || data.title === 'Nouveau ticket à affecter'
            || /besoin d['’]affectation immédiate|nouveau ticket créé/i.test(`${data.message || ''} ${data.voice_message || ''}`);
    };

    const isReminder = (notification: any) => {
        const data = notification?.data || {};
        return ['chef_reminder', 'technician_reminder'].includes(data.kind)
            || /rappel de prise en charge|escalade chef/i.test(data.title || '');
    };

    const isChefStatusUpdate = (notification: any) => {
        const data = notification?.data || {};
        return isChefDeService && (['ticket_closed', 'ticket_resolved'].includes(data.kind) || data.status === 'FERMÉ');
    };

    const taskMessage = (notification: any) => {
        const ticketNumber = notification?.data?.ticket_number || notification?.data?.ticket_id;
        if (isChefAssignment(notification)) {
            return ticketNumber
                ? `Chef de Service, le ticket numéro ${ticketNumber} vient d’être créé. Veuillez l’assigner immédiatement.`
                : notification?.data?.voice_message || notification?.data?.message;
        }
        return technicianAssignmentMessage(notification);
    };

    const showTaskAlert = (notification: any, reminder = false) => {
        const message = reminder
            ? (notification?.data?.voice_message || notification?.data?.message)
            : taskMessage(notification);
        if (!message) return;
        setTaskAlert({
            title: reminder ? 'Rappel après 5 minutes' : (isChefAssignment(notification) ? 'Nouveau ticket à assigner' : 'Nouveau ticket attribué'),
            ticketNumber: notification?.data?.ticket_number || notification?.data?.ticket_id || '',
            message,
            reminder,
        });
        if (localStorage.getItem('intek_audio_enabled') !== 'false') {
            announceEvent(message, reminder ? 'warning' : 'urgent');
        }
    };

    const showStatusAlert = (notification: any) => {
        const data = notification?.data || {};
        const isClosed = data.kind === 'ticket_closed' || data.status === 'FERMÉ';
        const message = data.voice_message || data.message;
        if (!message) return;
        setTaskAlert({
            title: isClosed ? 'Ticket fermé par ADS' : 'Ticket résolu',
            ticketNumber: data.ticket_number || data.ticket_id || '',
            message,
            reminder: false,
        });
        if (localStorage.getItem('intek_audio_enabled') !== 'false') announceEvent(message, isClosed ? 'success' : 'info');
    };

    useEffect(() => {
        if (darkMode) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    }, [darkMode]);

    useEffect(() => {
        const loadNotifications = async () => {
            try {
                const response = await api.get('/notifications');
                const items = response.data.data || [];
                setNotifications(items);
                // On dashboard entry, keep reminders and new tasks distinct.  If
                // both exist, the five-minute reminder is announced first, then
                // the newest newly-created/assigned ticket follows immediately.
                const newestUnreadReminder = items
                    .filter((item: any) => !item.read_at && isReminder(item))
                    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
                if (newestUnreadReminder && !announcedNotificationIds.current.has(newestUnreadReminder.id)) {
                    announcedNotificationIds.current.add(newestUnreadReminder.id);
                    showTaskAlert(newestUnreadReminder, true);
                }

                const newestUnreadTask = items
                    .filter((item: any) => !item.read_at && ((isTechnician && isTechnicianAssignment(item)) || (isChefDeService && isChefAssignment(item))))
                    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
                if (newestUnreadTask && !announcedNotificationIds.current.has(newestUnreadTask.id)) {
                    announcedNotificationIds.current.add(newestUnreadTask.id);
                    showTaskAlert(newestUnreadTask);
                }

                const newestStatusUpdate = items
                    .filter((item: any) => !item.read_at && isChefStatusUpdate(item))
                    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
                if (newestStatusUpdate && !announcedNotificationIds.current.has(newestStatusUpdate.id)) {
                    announcedNotificationIds.current.add(newestStatusUpdate.id);
                    showStatusAlert(newestStatusUpdate);
                }

                // Comments remain audible, but only after the operational task
                // alerts so they never hide a new assignment or a five-minute
                // reminder when the dashboard opens.
                const firstUnreadComment = items.find((item: any) => !item.read_at && item.data?.kind === 'comment' && item.data?.voice_message);
                const commentKey = `intek_announced_comment_${user?.id}`;
                if (firstUnreadComment && sessionStorage.getItem(commentKey) !== firstUnreadComment.id && localStorage.getItem('intek_audio_enabled') !== 'false') {
                    sessionStorage.setItem(commentKey, firstUnreadComment.id);
                    announceEvent(firstUnreadComment.data.voice_message, 'urgent');
                }
            } catch {
                // Silently fail — notifications non-blocking
            }
        };
        loadNotifications();
    }, [user?.id, isTechnician, isChefDeService]);

    useEffect(() => {
        if (!user?.id) return;
        const echo = getEcho();
        const channelName = `App.Models.User.${user.id}`;
        const channel = echo.private(channelName);
        channel.notification((notification: any) => {
            setNotifications(items => [notification, ...items.filter(i => i.id !== notification.id)]);
            // Dashboards listen to this browser-local event and refresh only
            // their data, never the whole page.  Each browser receives only its
            // own private notification through Reverb.
            if (notification?.data?.ticket_id) {
                window.dispatchEvent(new CustomEvent('grid:ticket-updated', { detail: notification.data }));
            }
            const isImmediateTask = (isTechnician && isTechnicianAssignment(notification))
                || (isChefDeService && isChefAssignment(notification));
            if (isImmediateTask) {
                announcedNotificationIds.current.add(notification.id);
                showTaskAlert(notification);
                return;
            }
            if ((isTechnician || isChefDeService) && isReminder(notification)) {
                announcedNotificationIds.current.add(notification.id);
                showTaskAlert(notification, true);
                return;
            }
            if (isChefStatusUpdate(notification)) {
                announcedNotificationIds.current.add(notification.id);
                showStatusAlert(notification);
                return;
            }
            // Comment alerts stay immediate, while task reminders are emitted by
            // the server only on their five-minute schedule.
            if (audioEnabled && notification?.data?.kind === 'comment') {
                const ticket = notification?.data?.ticket_number || notification?.data?.ticket_id;
                const status = notification?.data?.status;
                const text = notification?.data?.voice_message || (status === 'Réparation terminée'
                    ? `Le ticket numéro ${ticket} est terminé. Veuillez informer le client.`
                    : ticket ? `Vous devez traiter le ticket numéro ${ticket}.` : notification?.data?.message);
                if (text) announceEvent(text, 'warning');
            }
        });
        return () => echo.leave(channelName);
    }, [user?.id, audioEnabled, isTechnician, isChefDeService]);

    const handleToggleAudio = () => {
        const next = !audioEnabled;
        setAudioEnabled(next);
        localStorage.setItem('intek_audio_enabled', next ? 'true' : 'false');
        if (next) {
            // Called directly inside the button click: Chrome permits TTS here.
            unlockVoiceNotifications();
            announceEvent('Alertes sonores et vocales activées sur GRID.', 'success');
        }
    };

    const handleTestAudio = () => {
        unlockVoiceNotifications();
        testFrenchVoice().then(result => setVoiceStatus(result.detail));
        // The chime confirms Web Audio independently of the TTS test.
        announceEvent('Test de la synthèse vocale française et du signal sonore GRID.', 'urgent');
    };

    const markNotificationRead = async (notification: any) => {
        if (!notification.read_at) {
            await api.put(`/notifications/${notification.id}/read`).catch(() => {});
        }
        setNotificationOpen(false);
        navigate(`/tickets/${notification.data.ticket_id}`);
        setNotifications(items => items.map(i =>
            i.id === notification.id ? { ...i, read_at: new Date().toISOString() } : i
        ));
    };

    const handleLogout = () => {
        sessionStorage.removeItem('intek_token');
        sessionStorage.removeItem('intek_user');
        localStorage.removeItem('intek_token');
        localStorage.removeItem('intek_user');
        navigate('/login');
    };

    const hasRole = (roleList: string[]) => roles.some(r => roleList.includes(r));

    const navItems = [
        {
            name: 'Tableau de Bord',
            path: '/dashboard',
            icon: LayoutDashboard,
            roles: ['Administrateur', 'ADS', 'Chef de Service', 'Technicien'],
            description: 'Vue d\'ensemble'
        },
        {
            name: 'Nouveau Ticket',
            path: '/tickets/create',
            icon: FilePlus,
            roles: ['ADS'],
            description: 'Bon de dépôt SAV'
        },
        {
            name: 'Tous les Tickets',
            path: '/tickets',
            icon: Layers,
            roles: ['Administrateur', 'ADS', 'Chef de Service', 'Technicien'],
            description: 'Registre SAV complet'
        },
        {
            name: 'Utilisateurs & Audit',
            path: '/users',
            icon: Users,
            roles: ['Administrateur'],
            description: 'Console de sécurité'
        }
    ];

    const unreadCount = notifications.filter(n => !n.read_at).length;

    const SidebarContent = () => (
        <>
            {/* Brand Logo */}
            <div className={`flex min-h-28 items-center justify-center px-3 py-3 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                <img src="/images/grid-logo.svg" alt="GRID" className="h-24 w-full max-w-44 object-contain" />
            </div>

            {/* Role Badge */}
            <div className={`mx-4 my-3 px-3 py-2.5 rounded-2xl ${config.badgeBg} flex items-center gap-2.5`}>
                <div className={`w-8 h-8 rounded-xl bg-gradient-to-br ${config.gradient} flex items-center justify-center shadow`}>
                    <RoleIcon className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                    <div className={`text-[11px] font-black uppercase tracking-wider ${config.badgeText}`}>{config.label}</div>
                    <div className={`text-[11px] font-semibold truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{user?.name}</div>
                </div>
                <div className={`ml-auto w-2 h-2 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/50`} title="En ligne" />
            </div>

            {/* Navigation */}
            <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto">
                {navItems.filter(item => hasRole(item.roles)).map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.path ||
                        (item.path !== '/dashboard' && location.pathname.startsWith(item.path));
                    return (
                        <Link
                            key={item.path}
                            to={item.path}
                            onClick={() => setSidebarOpen(false)}
                            className={`group flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-all duration-200 relative ${
                                active
                                    ? `${config.navAccent} shadow-sm`
                                    : isDark
                                    ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                            }`}
                        >
                            {active && (
                                <span className="absolute left-0 inset-y-2 w-0.5 rounded-r-full"
                                      style={{ backgroundColor: config.accent }} />
                            )}
                            <Icon className={`w-4.5 h-4.5 shrink-0 transition-transform ${active ? '' : 'group-hover:scale-110'}`}
                                  style={active ? { color: config.accent } : {}}/>
                            <div className="flex-1 min-w-0">
                                <div>{item.name}</div>
                                <div className={`text-[10px] font-normal mt-0.5 ${
                                    active ? 'opacity-80' : isDark ? 'text-slate-600' : 'text-slate-400'
                                }`}>{item.description}</div>
                            </div>
                            {active && <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" style={{ color: config.accent }} />}
                        </Link>
                    );
                })}
            </nav>

            {/* Bottom Controls */}
            <div className={`p-4 border-t space-y-2 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                {/* Theme + Audio row */}
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setDarkMode(!darkMode)}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                            isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                        {darkMode ? 'Clair' : 'Sombre'}
                    </button>
                    <button
                        onClick={handleToggleAudio}
                        title={audioEnabled ? 'Désactiver le son' : 'Activer le son'}
                        className={`p-2 rounded-xl text-xs font-bold transition-all ${
                            audioEnabled
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400'
                                : isDark ? 'bg-slate-800 text-slate-500 hover:bg-slate-700' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                        }`}
                    >
                        {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    </button>
                    <button
                        onClick={handleTestAudio}
                        title="Tester le son"
                        className={`p-2 rounded-xl text-xs transition-all ${isDark ? 'bg-slate-800 text-amber-400 hover:bg-slate-700' : 'bg-amber-50 text-amber-600 hover:bg-amber-100'}`}
                    >
                        <Zap className="w-4 h-4" />
                    </button>
                </div>
                {voiceStatus && <p className={`px-1 text-[10px] leading-snug ${voiceStatus.startsWith('Voix active') ? 'text-emerald-500' : 'text-red-500'}`}>{voiceStatus}</p>}

                {/* Logout */}
                <button
                    onClick={handleLogout}
                    className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold rounded-xl transition-all cursor-pointer ${
                        isDark
                            ? 'text-slate-400 hover:bg-red-950/30 hover:text-red-400'
                            : 'text-slate-500 hover:bg-red-50 hover:text-red-600'
                    }`}
                >
                    <LogOut className="w-4 h-4" />
                    Déconnexion
                </button>
            </div>
        </>
    );

    return (
        <div className="flex h-screen bg-slate-50 dark:bg-slate-950 font-sans overflow-hidden">
            {/* Sidebar Desktop */}
            <aside className={`hidden md:flex md:flex-col md:w-64 border-r transition-colors duration-200 ${config.sidebarBg} ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <SidebarContent />
            </aside>

            {/* Mobile Sidebar Drawer */}
            {sidebarOpen && (
                <div className="fixed inset-0 z-50 flex md:hidden">
                    <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
                    <aside className={`relative w-72 flex flex-col shadow-2xl animate-in slide-in-from-left duration-200 ${config.sidebarBg} ${isDark ? 'border-r border-slate-800' : 'border-r border-slate-200'}`}>
                        <button
                            onClick={() => setSidebarOpen(false)}
                            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <SidebarContent />
                    </aside>
                </div>
            )}

            {/* Main Area */}
            <div className="flex-1 flex flex-col overflow-hidden">
                {/* Top Header */}
                <header className={`h-14 flex items-center justify-between px-5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors duration-200 shrink-0`}>
                    <div className="flex items-center gap-3">
                        <button
                            className="md:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                            onClick={() => setSidebarOpen(true)}
                        >
                            <Menu className="w-5 h-5" />
                        </button>
                        {/* Breadcrumb-style page title */}
                        <div className="flex items-center gap-2 text-sm">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                                {navItems.find(i =>
                                    location.pathname === i.path ||
                                    (i.path !== '/dashboard' && location.pathname.startsWith(i.path))
                                )?.name || 'Tableau de Bord'}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {/* Role chip */}
                        <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${config.badgeBg} ${config.badgeText}`}>
                            <RoleIcon className="w-3 h-3" />
                            {config.label}
                        </div>

                        {/* Notifications Bell */}
                        <div className="relative">
                            <button
                                onClick={() => setNotificationOpen(o => !o)}
                                className="relative p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 rounded-lg transition-colors"
                                aria-label="Notifications"
                            >
                                <Bell className="w-4.5 h-4.5" />
                                {unreadCount > 0 && (
                                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[9px] font-black leading-[18px] text-center animate-pulse">
                                        {unreadCount > 9 ? '9+' : unreadCount}
                                    </span>
                                )}
                            </button>

                            {notificationOpen && (
                                <div className="absolute right-0 top-full mt-2 w-80 max-h-96 overflow-y-auto z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl">
                                    <div className="px-4 py-3 font-bold text-sm border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                        <span>Notifications</span>
                                        {unreadCount > 0 && (
                                            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black">{unreadCount}</span>
                                        )}
                                    </div>
                                    {notifications.length === 0 ? (
                                        <p className="p-6 text-sm text-slate-400 text-center">Aucune notification.</p>
                                    ) : notifications.slice(0, 8).map(item => (
                                        <button
                                            key={item.id}
                                            onClick={() => markNotificationRead(item)}
                                            className={`w-full text-left px-4 py-3 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${!item.read_at ? 'bg-amber-50/60 dark:bg-amber-950/10' : ''}`}
                                        >
                                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{item.data?.title}</p>
                                            <p className="text-xs mt-0.5 text-slate-500 dark:text-slate-400 line-clamp-2">{item.data?.message}</p>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* Page Content */}
                <main className="flex-1 overflow-y-auto p-5 md:p-7">
                    {children}
                </main>

                <AccountabilityWatcher />

                {taskAlert && (
                    <div className={`fixed right-6 top-20 z-50 w-[min(24rem,calc(100vw-3rem))] rounded-2xl border p-4 text-white shadow-2xl animate-in slide-in-from-right duration-300 ${taskAlert.reminder ? 'border-amber-400/50 bg-amber-950 shadow-amber-950/40' : 'border-emerald-400/50 bg-emerald-950 shadow-emerald-950/40'}`}>
                        <div className="flex items-start gap-3">
                            <div className={`rounded-xl p-2 ${taskAlert.reminder ? 'bg-amber-400/20 text-amber-300' : 'bg-emerald-400/20 text-emerald-300'}`}>
                                <Bell className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className={`text-xs font-black uppercase tracking-wide ${taskAlert.reminder ? 'text-amber-300' : 'text-emerald-300'}`}>{taskAlert.title}</p>
                                <p className="mt-1 font-mono text-sm font-black text-amber-300">Ticket {taskAlert.ticketNumber}</p>
                                <p className="mt-1 text-xs font-semibold leading-snug text-slate-100">{taskAlert.message}</p>
                            </div>
                            <button onClick={() => setTaskAlert(null)} className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Fermer la notification">
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
