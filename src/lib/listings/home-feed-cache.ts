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
let pendingInterests = 0;

export function invalidateHomeFeed() {
    feedsByEntry.clear();
}

export async function trackFeedInterest<T>(request: Promise<T>, affectsFeed: (result: T) => boolean = () => true) {
    pendingInterests++;
    try {
        const result = await request;
        if (affectsFeed(result)) invalidateHomeFeed();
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
