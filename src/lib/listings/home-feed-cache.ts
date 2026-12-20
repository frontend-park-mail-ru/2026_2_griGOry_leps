import type { AdCard } from '@/lib/api';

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

export function invalidateHomeFeed() {
    feedsByEntry.clear();
}

export function getSavedFeed(position: number) {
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
