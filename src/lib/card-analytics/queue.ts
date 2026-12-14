import { prepareCardEvents, sendCardEvents, type CardEvent } from '@/lib/api';
import { logWarn } from '@/lib/core';
import { hasMouse, tabSessionId } from './session';

const BATCH_SIZE = 20;
const FLUSH_DELAY_MS = 5000;

export interface CardEventQueue {
    push(event: CardEvent): void;
    flush(keepalive?: boolean): void;
    dispose(): void;
}

export function createCardEventQueue(): CardEventQueue {
    let events: CardEvent[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;

    const stopTimer = () => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
    };

    const flush = (keepalive = false) => {
        stopTimer();
        if (!events.length) return;
        const batch = { session_id: tabSessionId(), pointer: hasMouse() ? 'mouse' as const : 'touch' as const, events };
        events = [];
        sendCardEvents(batch, { keepalive }).catch((err: unknown) => {
            logWarn('Не удалось отправить события карточек:', err);
        });
    };

    return {
        push(event) {
            if (!events.length) prepareCardEvents();
            events.push(event);
            if (events.length >= BATCH_SIZE) flush();
            else timer ??= setTimeout(() => flush(), FLUSH_DELAY_MS);
        },
        flush,
        dispose: stopTimer,
    };
}
