import { ApiError, prepareCardEvents, sendCardEvents, type CardEvent } from '@/lib/api';
import { logWarn } from '@/lib/core';
import { hasMouse, tabSessionId } from './session';

const BATCH_SIZE = 20;
const MAX_PENDING = 100;
const FLUSH_DELAY_MS = 5000;

export interface CardEventQueue {
    push(event: CardEvent): void;
    flush(keepalive?: boolean): void;
    dispose(): void;
}

function isRetryable(err: unknown): boolean {
    return !(err instanceof ApiError) || err.status === 0 || err.status === 429 || err.status >= 500;
}

export function createCardEventQueue(): CardEventQueue {
    let pending: CardEvent[] = [];
    let sending = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const stopTimer = () => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
    };

    const trim = () => {
        if (pending.length > MAX_PENDING) pending = pending.slice(-MAX_PENDING);
    };

    const schedule = () => {
        if (pending.length >= BATCH_SIZE) flush();
        else if (pending.length) timer ??= setTimeout(() => flush(), FLUSH_DELAY_MS);
    };

    const send = (events: CardEvent[], keepalive: boolean) => {
        const batch = { session_id: tabSessionId(), pointer: hasMouse() ? 'mouse' as const : 'touch' as const, events };
        if (!keepalive) sending = true;
        sendCardEvents(batch, { keepalive })
            .catch((err: unknown) => {
                logWarn('Не удалось отправить события карточек:', err);
                if (!isRetryable(err)) return;
                pending = [...events, ...pending];
                trim();
            })
            .finally(() => {
                if (keepalive) return;
                sending = false;
                schedule();
            });
    };

    function flush(keepalive = false) {
        stopTimer();
        if (keepalive) {
            while (pending.length) send(pending.splice(0, BATCH_SIZE), true);
            return;
        }
        if (sending || !pending.length) return;
        send(pending.splice(0, BATCH_SIZE), false);
    }

    return {
        push(event) {
            if (!pending.length) prepareCardEvents();
            pending.push(event);
            trim();
            if (pending.length >= BATCH_SIZE) flush();
            else timer ??= setTimeout(() => flush(), FLUSH_DELAY_MS);
        },
        flush,
        dispose: stopTimer,
    };
}
