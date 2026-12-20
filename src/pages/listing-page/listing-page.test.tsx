import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { getListing, type Listing } from '@/lib/api';
import { ListingPage } from './listing-page';

vi.mock('@/lib/api', async (original) => ({
    ...(await original<typeof import('@/lib/api')>()),
    getListing: vi.fn(),
}));

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

function makeListing(overrides: Partial<Listing>): Listing {
    return {
        id: 7,
        title: 'Велосипед',
        category: null,
        description: '',
        photos: [],
        price: '1500.00',
        is_free: false,
        is_negotiable: false,
        condition: null,
        city: 'Москва',
        address: null,
        has_delivery: false,
        attributes: [],
        status: 'active',
        close_reason: null,
        seller: { id: 3, first_name: 'Анна', avatar_url: null, rating: 0, reviews_count: 0, created_at: '2026-10-01T10:00:00Z' },
        is_owner: false,
        in_cart: false,
        published_at: null,
        created_at: '2026-10-01T10:00:00Z',
        updated_at: '2026-10-01T10:00:00Z',
        ...overrides,
    };
}

it('при возврате во вкладку обновляет срок продвижения и возвращает кнопку после окончания', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const listing = makeListing({ is_owner: true });
    vi.mocked(getListing)
        .mockResolvedValueOnce({ ...listing, promoted_until: '2099-12-17T12:00:00Z' })
        .mockResolvedValueOnce(listing);
    const root = document.createElement('div');
    render(root, <ListingPage listing={listing} similar={[]} user={null} />);
    try {
        expect(root.textContent).toContain('Продвинуть');
        window.dispatchEvent(new Event('focus'));
        await vi.waitFor(() => expect(root.querySelector('.listing-price-card__promotion')?.textContent).toContain('2099'));
        expect(root.textContent).not.toContain('Продвинуть');
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.waitFor(() => expect(root.textContent).toContain('Продвинуть'));
        expect(root.querySelector('.listing-price-card__promotion')).toBeNull();
    } finally {
        render(root, null);
    }
});

it.each([
    [0, '0 просмотров'],
    [12, '12 просмотров'],
    [undefined, null],
])('показывает на карточке покупателя только доступное число просмотров (%s)', (viewsCount, text) => {
    const listing = makeListing(viewsCount === undefined ? {} : { views_count: viewsCount });
    const root = document.createElement('div');
    render(root, <ListingPage listing={listing} similar={[]} user={null} />);

    expect(root.querySelector('h1')?.textContent).toBe('Велосипед');
    expect(root.querySelector('.listing-page__meta')?.textContent ?? null).toBe(text);

    render(root, null);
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

it('помечает похожие объявления источником «listing»', () => {
    const listing: Listing = {
        id: 7,
        title: 'Велосипед',
        category: null,
        description: '',
        photos: [],
        price: '1500.00',
        is_free: false,
        is_negotiable: false,
        condition: null,
        city: 'Москва',
        address: null,
        has_delivery: false,
        attributes: [],
        status: 'active',
        close_reason: null,
        seller: { id: 3, first_name: 'Анна', avatar_url: null, rating: 0, reviews_count: 0, created_at: '2026-10-01T10:00:00Z' },
        is_owner: false,
        in_cart: false,
        published_at: null,
        created_at: '2026-10-01T10:00:00Z',
        updated_at: '2026-10-01T10:00:00Z',
    };
    const similar = [8, 9].map((id) => ({
        id, title: `Похожее ${id}`, price: '900.00', is_free: false, image_url: null,
        city: 'Москва', has_delivery: false, created_at: '2026-10-01T10:00:00Z',
    }));
    const root = document.createElement('div');
    render(root, <ListingPage listing={listing} similar={similar} user={null} />);

    const sources = [...root.querySelectorAll<HTMLElement>('.product-card')].map((card) => card.dataset.cardSource);
    expect(sources).toEqual(['listing', 'listing']);
    render(root, null);
});
