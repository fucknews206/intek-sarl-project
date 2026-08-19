import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import api, { getStoredUser } from '../lib/api';

interface AccountabilityAlert {
    ticket_id: number;
    ticket_number: string;
    current_status: string;
    priority: string;
    responsible_role: string;
    responsible_person: string;
    minutes_elapsed: number;
    minutes_until_sla: number;
    level: 'normal' | 'info' | 'warning' | 'critical';
    action: string;
    voice_message: string | null;
    is_overdue: boolean;
}

export default function AccountabilityWatcher() {
    const [alerts, setAlerts] = useState<AccountabilityAlert[]>([]);
    const user = getStoredUser();
    const roles: string[] = user?.roles || (user?.role ? [user.role] : []);
    const isChefDeService = roles.includes('Chef de Service');
    const isTechnician = roles.includes('Technicien');

    const checkAccountability = async () => {
        try {
            const res = await api.get('/accountability/my-alerts');
            const newAlerts: AccountabilityAlert[] = res.data.alerts || [];

            // An alert is displayed only when the server says its reminder is due.
            // Layout handles the matching private notification (visual + voice) so
            // the same reminder is never announced twice.
            const dueAlerts = newAlerts.filter(alert => {
                if (!alert.voice_message) return false;
                if (isChefDeService) return alert.responsible_role === 'Chef de Service' && alert.action === 'escalate_chef';
                return isTechnician && alert.responsible_role === 'Technicien' && alert.action === 'reminder';
            });
            setAlerts(dueAlerts);

        } catch (e) {
            // Silence when backend offline
        }
    };

    useEffect(() => {
        // Assignment reminders remain private to the relevant operational role.
        if (!isChefDeService && !isTechnician) {
            setAlerts([]);
            return;
        }

        checkAccountability();
        const interval = setInterval(checkAccountability, 60000); // Analyse automatique toutes les minutes
        return () => clearInterval(interval);
    }, [isChefDeService, isTechnician]);

    if (alerts.length === 0) return null;

    return (
        <div className="fixed bottom-6 right-6 z-40 max-w-md w-full space-y-3 animate-in slide-in-from-bottom duration-300">
            {alerts.slice(0, 3).map((alert) => (
                <div
                    key={alert.ticket_id}
                    className={`p-4 rounded-2xl border shadow-2xl backdrop-blur-md flex items-start gap-3 transition-all animate-pulse ${
                        alert.level === 'critical'
                            ? 'bg-red-950/90 border-red-500 text-white shadow-red-500/20'
                            : 'bg-amber-950/90 border-amber-500 text-white shadow-amber-500/20'
                    }`}
                >
                    <div className="p-2 rounded-xl bg-white/10 shrink-0">
                        <ShieldAlert className="w-5 h-5 text-red-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-xs tracking-wider uppercase text-amber-300">
                                Ticket {alert.ticket_number}
                            </span>
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-white/20">
                                {alert.responsible_role}
                            </span>
                        </div>
                        <p className="text-xs font-semibold mt-1 leading-snug">{alert.voice_message}</p>
                        <div className="flex items-center justify-between text-[10px] text-slate-300 mt-2 pt-2 border-t border-white/10">
                            <span>Responsable : <strong>{alert.responsible_person}</strong></span>
                            <span>{alert.is_overdue ? 'DÉPASSÉ' : `SLA : ${alert.minutes_until_sla} min`}</span>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}
