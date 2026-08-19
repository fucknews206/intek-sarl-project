// Web Audio API & Web Speech API Notification Engine

let audioContext: AudioContext | null = null;
let reminderIntervalId: number | null = null;
let announcementQueue: Promise<void> = Promise.resolve();

function frenchVoice(): SpeechSynthesisVoice | undefined {
    const voices = window.speechSynthesis.getVoices();
    const female = voices.find(v => v.lang.toLowerCase().startsWith('fr') && /(amelie|audrey|denise|hortense|julie|marie|sophie|virginie|female|femme)/i.test(v.name));
    return female || voices.find(v => v.lang.toLowerCase().startsWith('fr'));
}

/** Must be called from a click/submit gesture before dashboard announcements. */
export function unlockVoiceNotifications(): void {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
    window.speechSynthesis.resume();
    // Chrome grants later utterances after a user-gesture initiated utterance.
    const primer = new SpeechSynthesisUtterance(' ');
    primer.volume = 0;
    window.speechSynthesis.speak(primer);
}

export function testFrenchVoice(): Promise<{ ok: boolean; detail: string }> {
    if (!('speechSynthesis' in window)) return Promise.resolve({ ok: false, detail: 'La synthèse vocale n’est pas prise en charge par ce navigateur.' });
    unlockVoiceNotifications();
    return new Promise((resolve) => {
        const voice = frenchVoice();
        const utterance = new SpeechSynthesisUtterance('Test de la synthèse vocale française GRID.');
        utterance.lang = voice?.lang || 'fr-FR';
        utterance.voice = voice || null;
        utterance.onstart = () => resolve({ ok: true, detail: `Voix active : ${voice?.name || 'voix système par défaut'}.` });
        utterance.onerror = (event) => resolve({ ok: false, detail: `Synthèse vocale bloquée ou indisponible : ${event.error || 'erreur inconnue'}.` });
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utterance);
        window.setTimeout(() => { if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) resolve({ ok: false, detail: 'Aucune voix système disponible ou lecture bloquée par le navigateur.' }); }, 1200);
    });
}

export function getAudioContext(): AudioContext {
    if (!audioContext) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioContext = new AudioCtx();
    }
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    return audioContext;
}

export type Priority = 'info' | 'warning' | 'urgent' | 'success';

/**
 * Joue une tonalité audio synthétisée adaptée à la priorité
 */
export function playChime(priority: Priority = 'info') {
    try {
        const ctx = getAudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(ctx.destination);

        const now = ctx.currentTime;

        if (priority === 'info') {
            osc.frequency.setValueAtTime(880, now);
            osc.frequency.exponentialRampToValueAtTime(1100, now + 0.15);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
            osc.start(now);
            osc.stop(now + 0.3);
        } else if (priority === 'warning') {
            osc.frequency.setValueAtTime(660, now);
            osc.frequency.setValueAtTime(880, now + 0.15);
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
            osc.start(now);
            osc.stop(now + 0.4);
        } else if (priority === 'urgent') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(1200, now);
            osc.frequency.setValueAtTime(900, now + 0.15);
            osc.frequency.setValueAtTime(1200, now + 0.3);
            gain.gain.setValueAtTime(0.25, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
            osc.start(now);
            osc.stop(now + 0.5);
        } else if (priority === 'success') {
            osc.frequency.setValueAtTime(523.25, now); // C5
            osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
            osc.frequency.setValueAtTime(783.99, now + 0.2); // G5
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
            osc.start(now);
            osc.stop(now + 0.45);
        }
    } catch (e) {
        console.warn('AudioContext requires user interaction first', e);
    }
}

/**
 * Prononce un message en français via la Web Speech API
 */
export function speakFrench(text: string) {
    if (!('speechSynthesis' in window)) return;
    try {
        // Use the direct invocation pattern used by the reference engine.
        // The newest alert is the relevant one for an urgent dashboard event.
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const voice = frenchVoice();
        utterance.lang = voice?.lang || 'fr-FR';
        utterance.voice = voice || null;
        utterance.rate = 1.0;
        utterance.pitch = voice && /(amelie|audrey|denise|hortense|julie|marie|sophie|virginie|female|femme)/i.test(voice.name) ? 1.12 : 1.0;
        utterance.onerror = event => console.warn('Speech synthesis error:', event.error);
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utterance);
    } catch (error) { console.warn('Speech synthesis error:', error); }
}

/**
 * Annonce un événement complet (Son + Synthèse Vocale)
 */
export function announceEvent(message: string, priority: Priority = 'info') {
    const audioEnabled = localStorage.getItem('intek_audio_enabled') !== 'false';
    if (!audioEnabled) return;

    // Several events may arrive together (for example an outstanding reminder
    // followed by a newly created ticket). Queue them so the newest task never
    // cuts off the preceding announcement.
    announcementQueue = announcementQueue
        .catch(() => undefined)
        .then(() => new Promise<void>((resolve) => {
            playChime(priority);
            if (!('speechSynthesis' in window)) {
                resolve();
                return;
            }
            const utterance = new SpeechSynthesisUtterance(message);
            const voice = frenchVoice();
            utterance.lang = voice?.lang || 'fr-FR';
            utterance.voice = voice || null;
            utterance.rate = 1;
            utterance.onend = () => resolve();
            utterance.onerror = () => resolve();
            window.speechSynthesis.resume();
            window.speechSynthesis.speak(utterance);
        }));
}

/**
 * Demarre la boucle de rappels automatiques périodiques (fréquence en minutes, par défaut 5 min)
 */
export function startReminderLoop(getUrgentTicketsMessage: () => string | null, intervalMinutes: number = 5) {
    stopReminderLoop();
    reminderIntervalId = window.setInterval(() => {
        const msg = getUrgentTicketsMessage();
        if (msg) {
            announceEvent(msg, 'urgent');
        }
    }, intervalMinutes * 60 * 1000);
}

export function stopReminderLoop() {
    if (reminderIntervalId !== null) {
        window.clearInterval(reminderIntervalId);
        reminderIntervalId = null;
    }
}
