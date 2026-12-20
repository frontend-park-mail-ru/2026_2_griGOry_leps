import { ApiError, prepareCardEvents, sendCardEvents, type CardEvent } from '@/lib/api';
import { logWarn } from '@/lib/core';
import { hasMouse, tabSessionId } from './session';

const BATCH_SIZE = 20;
const MAX_PENDING = 100;
const FLUSH_DELAY_MS = 5000;
const RETRY_DELAYS_MS = [5000, 10000, 20000];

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
    let retry: { events: CardEvent[]; timer: ReturnType<typeof setTimeout> } | null = null;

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

    const send = (events: CardEvent[], keepalive: boolean, attempt = 0) => {
        const batch = { session_id: tabSessionId(), pointer: hasMouse() ? 'mouse' as const : 'touch' as const, events };
        if (!keepalive) sending = true;
        sendCardEvents(batch, { keepalive }).then(
            () => {
                if (keepalive) return;
                sending = false;
                schedule();
            },
            (err: unknown) => {
                logWarn('Не удалось отправить события карточек:', err);
                const retryable = isRetryable(err);
                if (keepalive) {
                    if (retryable) {
                        pending = [...events, ...pending];
                        trim();
                        timer ??= setTimeout(() => flush(), FLUSH_DELAY_MS);
                    }
                    return;
                }
                if (retryable && attempt < RETRY_DELAYS_MS.length) {
                    retry = {
                        events,
                        timer: setTimeout(() => {
                            retry = null;
                            send(events, false, attempt + 1);
                        }, RETRY_DELAYS_MS[attempt]),
                    };
                    return;
                }
                sending = false;
                schedule();
            },
        );
    };

    function flush(keepalive = false) {
        stopTimer();
        if (keepalive) {
            if (retry) {
                clearTimeout(retry.timer);
                send(retry.events, true);
                retry = null;
                sending = false;
            }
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
        dispose() {
            stopTimer();
            if (retry) clearTimeout(retry.timer);
            retry = null;
        },
    };
}
