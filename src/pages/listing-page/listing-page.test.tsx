import { afterEach, expect, it, vi } from 'vitest';
import { getListing, type Listing } from '@/lib/api';
import { ListingPage } from './listing-page';

vi.mock('@/lib/api', async (original) => ({
    ...(await original<typeof import('@/lib/api')>()),
    getListing: vi.fn(),
}));

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

it('refreshes the owner cart count without recording a view and stops after unmount', async () => {
    vi.useFakeTimers();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const listing = { id: 7, is_owner: true, activity: { carts: 0, contacts: 0, favorites: 0 } } as Listing;
    vi.mocked(getListing).mockResolvedValue({ ...listing, activity: { ...listing.activity!, carts: 1 } });
    const page = new ListingPage({ listing, similar: [], user: null });
    page.componentDidMount();
    try {
        await vi.advanceTimersByTimeAsync(30_000);
        expect(getListing).toHaveBeenCalledWith(7);
        expect(page.state.listing.activity?.carts).toBe(1);
    } finally {
        page.componentWillUnmount();
    }
    await vi.advanceTimersByTimeAsync(30_000);
    expect(getListing).toHaveBeenCalledTimes(1);
});
