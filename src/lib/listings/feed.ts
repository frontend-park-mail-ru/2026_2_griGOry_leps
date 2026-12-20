import type { AdCard, AdPage } from '@/lib/api';

export interface FeedState {
    items: AdCard[];
    total: number;
    cursor: string | null;
    loading: boolean;
    error: boolean;
    complete: boolean;
}

const MAX_CACHED_FEEDS = 5;
const feedsByEntry = new Map<number, FeedState>();
let pendingInterests = 0;

export function clearFeedCache() {
    feedsByEntry.clear();
}

export async function trackFeedInterest<T>(request: Promise<T>, affectsFeed: (result: T) => boolean = () => true) {
    pendingInterests++;
    try {
        const result = await request;
        if (affectsFeed(result)) clearFeedCache();
        return result;
    } finally {
        pendingInterests--;
    }
}

export function getSavedFeed(position: number) {
    if (pendingInterests > 0) return undefined;
    return feedsByEntry.get(position);
}

export function saveFeed(position: number, state: FeedState) {
    feedsByEntry.delete(position);
    feedsByEntry.set(position, state);

    if (feedsByEntry.size > MAX_CACHED_FEEDS) {
        const oldest = feedsByEntry.keys().next();
        if (!oldest.done) feedsByEntry.delete(oldest.value);
    }
}

export function appendListingPage(items: AdCard[], cursor: string | null, page: AdPage) {
    const seen = new Set(items.map((item) => item.id));
    const received = page.items ?? [];
    const added = received.filter((item) => !seen.has(item.id) && seen.add(item.id));
    const next = [...items, ...added];
    const nextCursor = page.next_cursor ?? null;

    return {
        items: next,
        total: page.total,
        cursor: nextCursor,
        complete: next.length >= page.total || received.length === 0 || (added.length === 0 && nextCursor === cursor),
    };
}
