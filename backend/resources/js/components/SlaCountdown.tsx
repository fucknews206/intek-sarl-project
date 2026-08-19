import { useEffect, useState } from 'react';
import { AlarmClock, AlertTriangle } from 'lucide-react';

type Sla = {
    due_at?: string;
    remaining_seconds?: number;
    overdue?: boolean;
    color?: string;
    label?: string;
    stopped?: boolean;
    elapsed_seconds?: number;
};

function computeDisplay(dueAt: string): { label: string; seconds: number } {
    const seconds = Math.floor((new Date(dueAt).getTime() - Date.now()) / 1000);
    const abs = Math.abs(seconds);
    const days = Math.floor(abs / 86400);
    const hours = Math.floor((abs % 86400) / 3600);
    const mins = Math.floor((abs % 3600) / 60);
    const secs = abs % 60;
    const prefix = seconds < 0 ? 'SLA EXPIRÉ — ' : '';
    const label = `${prefix}${days}J ${String(hours).padStart(2, '0')}H ${String(mins).padStart(2, '0')}M ${String(secs).padStart(2, '0')}S`;
    return { label, seconds };
}

function formatElapsed(seconds: number): string {
    const days = Math.floor(seconds / 86400); const hours = Math.floor((seconds % 86400) / 3600); const mins = Math.floor((seconds % 3600) / 60); const secs = seconds % 60;
    return `${days}J ${String(hours).padStart(2, '0')}H ${String(mins).padStart(2, '0')}M ${String(secs).padStart(2, '0')}S`;
}

type ColorKey = 'green' | 'yellow' | 'orange' | 'red' | 'overdue';

const colorMap: Record<ColorKey, { badge: string; dot: string }> = {
    green:   { badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900/40', dot: 'bg-emerald-500' },
    yellow:  { badge: 'bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950/30 dark:text-yellow-300 dark:border-yellow-900/40', dot: 'bg-yellow-500' },
    orange:  { badge: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/30 dark:text-orange-300 dark:border-orange-900/40', dot: 'bg-orange-500' },
    red:     { badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-900/40', dot: 'bg-red-500' },
    overdue: { badge: 'bg-red-600 text-white border-red-700 dark:bg-red-700 animate-sla-urgent shadow-lg shadow-red-500/30', dot: 'bg-white' },
};

function getColorKey(seconds: number): ColorKey {
    if (seconds < 0) return 'overdue';
    if (seconds < 4 * 3600) return 'red';
    if (seconds < 12 * 3600) return 'orange';
    if (seconds < 24 * 3600) return 'yellow';
    return 'green';
}

interface Props {
    sla?: Sla;
    depositDate?: string;
    slaHours?: number;
    compact?: boolean;
}

export default function SlaCountdown({ sla, depositDate, slaHours = 48, compact = false }: Props) {
    // Support both: explicit sla object OR computed from depositDate + slaHours
    const dueAt = sla?.due_at ?? (depositDate
        ? new Date(new Date(depositDate).getTime() + slaHours * 60 * 60 * 1000).toISOString()
        : null);

    const [display, setDisplay] = useState<{ label: string; seconds: number } | null>(sla?.stopped ? { label: formatElapsed(sla.elapsed_seconds || 0), seconds: 0 } : dueAt ? computeDisplay(dueAt) : null);

    useEffect(() => {
        if (!dueAt || sla?.stopped) return;
        const update = () => setDisplay(computeDisplay(dueAt));
        update();
        const timer = window.setInterval(update, 1000);
        return () => window.clearInterval(timer);
    }, [dueAt, sla?.stopped, sla?.elapsed_seconds]);

    if (!dueAt || !display) return null;

    const colorKey = sla?.stopped ? (sla.overdue ? 'overdue' : 'green') : getColorKey(display.seconds);
    const { badge, dot } = colorMap[colorKey];
    const isOverdue = !sla?.stopped && display.seconds < 0;

    if (compact) {
        return (
            <span
                className={`inline-flex items-center gap-1 rounded-full border font-bold px-2 py-0.5 text-[10px] leading-none ${badge}`}
                title={`Échéance SLA : ${new Date(dueAt).toLocaleString('fr-FR')}`}
            >
                <span className={`w-1.5 h-1.5 rounded-full ${dot} ${isOverdue ? 'animate-pulse' : ''}`} />
                {display.label}
            </span>
        );
    }

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border font-bold px-3 py-1.5 text-xs ${badge}`}
            title={`Échéance SLA : ${new Date(dueAt).toLocaleString('fr-FR')}`}
        >
            {isOverdue
                ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                : <AlarmClock className="w-3.5 h-3.5 shrink-0" />
            }
            {display.label}
        </span>
    );
}
