import { newIdempotencyKey } from '@/lib/api';

const SESSION_KEY = 'goget:card-analytics-session';

let fallbackId: string | null = null;

export function tabSessionId(): string {
    try {
        let id = sessionStorage.getItem(SESSION_KEY);
        if (!id) {
            id = newIdempotencyKey();
            sessionStorage.setItem(SESSION_KEY, id);
        }
        return id;
    } catch {
        fallbackId ??= newIdempotencyKey();
        return fallbackId;
    }
}

export function hasMouse(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
}
