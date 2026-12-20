import { getCsrfToken } from './csrf';
import { ensureOk } from './errors';
import { request } from './request';

export type CardSource = 'home' | 'category' | 'search' | 'listing' | 'seller' | 'favorites';

export type CardEventType = 'impression' | 'hover' | 'click';

export interface CardEvent {
    type: CardEventType;
    listing_id: number;
    source: CardSource;
    at: string;
}

export interface CardEventsBatch {
    session_id: string;
    pointer: 'mouse' | 'touch';
    events: CardEvent[];
}

export async function sendCardEvents(batch: CardEventsBatch, { keepalive = false }: { keepalive?: boolean } = {}): Promise<void> {
    await ensureOk(await request('/analytics/card-events', {
        method: 'POST',
        body: JSON.stringify(batch),
        keepalive,
    }));
}

export function prepareCardEvents(): void {
    getCsrfToken().catch(() => {});
}
