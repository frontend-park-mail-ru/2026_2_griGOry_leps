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
});

it.each([
    [0, '0 просмотров'],
    [12, '12 просмотров'],
    [undefined, null],
])('показывает на карточке покупателя только доступное число просмотров (%s)', (viewsCount, text) => {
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
        ...(viewsCount === undefined ? {} : { views_count: viewsCount }),
    };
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

function shareListing(overrides: Partial<Listing> = {}): Listing {
    return {
        id: 234,
        title: 'Велосипед Stels',
        category: null,
        description: '',
        photos: [],
        price: '15000.00',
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

it('кнопка «Поделиться объявлением» под корзиной открывает окно с QR', async () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(root, <ListingPage listing={shareListing()} similar={[]} user={null} />);

    const share = root.querySelector<HTMLButtonElement>('.listing-price-card__share')!;
    expect(share.textContent).toBe('Поделиться объявлением');
    expect(share.previousElementSibling?.textContent).toBe('Добавить в корзину');

    share.click();
    await vi.waitFor(() => expect(root.querySelector('.qr-share__code')).not.toBeNull());
    expect(root.querySelector('#qr-share-title')?.textContent).toBe('Поделиться объявлением');
    expect(root.querySelector('.qr-share__name')?.textContent).toBe('Велосипед Stels');

    root.querySelector<HTMLButtonElement>('.qr-share__close')!.click();
    await vi.waitFor(() => expect(root.querySelector('.qr-share')).toBeNull());
    render(root, null);
});

it('иконка «Поделиться» в мобильной шапке открывает окно с QR и есть у владельца', async () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(root, <ListingPage listing={shareListing({ is_owner: true })} similar={[]} user={null} />);

    expect(root.querySelector('.listing-price-card__share')).toBeNull();
    const icon = root.querySelector<HTMLButtonElement>('.listing-page__share')!;
    expect(icon.getAttribute('aria-label')).toBe('Поделиться объявлением');
    expect(icon.nextElementSibling?.classList.contains('listing-page__menu')).toBe(true);

    icon.click();
    await vi.waitFor(() => expect(root.querySelector('#qr-share-title')?.textContent).toBe('Поделиться объявлением'));
    render(root, null);
});
