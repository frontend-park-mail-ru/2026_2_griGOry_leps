import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { addToCart, getListing, type Listing, type User } from '@/lib/api';
import { listingPoint } from '@/components/listing-location/point';
import { ListingPage } from './listing-page';

vi.mock('@/lib/api', async (original) => ({
    ...(await original<typeof import('@/lib/api')>()),
    getListing: vi.fn(),
    addToCart: vi.fn(),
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

function historyPoints(...prices: string[]) {
    return prices.map((price, i) => ({ price, changed_at: `2026-11-${10 + i}T12:00:00Z` }));
}

async function openHistory(overrides: Partial<Listing>) {
    const root = document.createElement('div');
    document.body.append(root);
    render(root, <ListingPage listing={makeListing(overrides)} similar={[]} user={null} />);
    root.querySelector<HTMLButtonElement>('.price-history__link')!.click();
    await vi.waitFor(() => expect(root.querySelector('dialog[open]')).toBeTruthy());
    return root;
}

function cleanup(root: HTMLElement) {
    render(root, null);
    root.remove();
}

it('показывает историю черновика без текущей цены и не сравнивает её с начальной', async () => {
    const root = await openHistory({
        status: 'draft', is_owner: true, price: null,
        price_history: historyPoints('900', '800', '700', '600', '500'),
    });
    try {
        expect(root.querySelector('.listing-price-card__price')?.textContent).toBe('Цена не указана');
        expect(root.textContent).not.toContain('Цена снижена');
        expect(root.querySelector('.price-history__row strong')?.textContent).toBe('500 ₽');
        root.querySelector<HTMLButtonElement>('dialog .price-history__link')!.click();
        await vi.waitFor(() => expect(root.querySelectorAll('.price-history__row')).toHaveLength(5));
        expect(root.querySelector('.price-history__summary')).toBeNull();
    } finally {
        cleanup(root);
    }
});

it('скрывает ссылку у черновика без цены и истории', () => {
    const root = document.createElement('div');
    const listing = makeListing({ status: 'draft', is_owner: true, price: null, price_history: [] });
    render(root, <ListingPage listing={listing} similar={[]} user={null} />);
    try {
        expect(root.querySelector('.price-history__link')).toBeNull();
    } finally {
        cleanup(root);
    }
});

it('показывает изменение до нуля, копейки и дату публикации', async () => {
    const root = await openHistory({ price: '0.00', is_free: true, price_history: historyPoints('100', '150.25', '0') });
    try {
        expect(root.querySelectorAll('dialog circle')).toHaveLength(3);
        const rows = root.querySelectorAll('.price-history__row');
        expect(rows[0].textContent).toContain('Даром');
        expect(rows[0].textContent).toContain('−150,25');
        expect(rows[1].textContent).toContain('+50,25');
        expect(rows[2].textContent).toContain('Размещено 10 ноября');
        expect(root.textContent).toContain('Цена снижена');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await vi.waitFor(() => expect(root.querySelector('dialog')).toBeNull());
    } finally {
        cleanup(root);
    }
});

it('после закрытия истории кнопкой «Назад» изменение размера окна не открывает её снова', async () => {
    const root = await openHistory({ price_history: historyPoints('1700', '1500') });
    try {
        const trigger = root.querySelector<HTMLButtonElement>('.price-history__link')!;
        root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
        await vi.waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'));
        window.dispatchEvent(new Event('resize'));
        expect(root.querySelector('dialog')).toBeNull();
        expect(document.activeElement).toBe(trigger);

        trigger.click();
        await vi.waitFor(() => expect(root.querySelector('dialog[open]')).toBeTruthy());
    } finally {
        cleanup(root);
    }
});

it('показывает три изменения в превью и разницу с первой ценой в полном списке', async () => {
    const root = await openHistory({ price_history: historyPoints('1000', '1200', '1400', '1300', '1500') });
    try {
        expect(root.querySelectorAll('.price-history__row')).toHaveLength(3);
        expect(root.querySelectorAll('dialog circle')).toHaveLength(4);
        const more = root.querySelector<HTMLButtonElement>('dialog .price-history__link')!;
        expect(more.textContent).toContain('Показать все изменения (4)');
        more.click();
        await vi.waitFor(() => expect(root.querySelectorAll('.price-history__row')).toHaveLength(5));
        expect(root.textContent).toContain('дороже на 500');
        expect(root.textContent).not.toContain('Цена снижена');
        document.body.click();
        await vi.waitFor(() => expect(root.querySelector('dialog')).toBeNull());
    } finally {
        cleanup(root);
    }
});

it('повторно получает историю без просмотра и обновляет цену карточки', async () => {
    vi.mocked(getListing).mockResolvedValueOnce(makeListing({ price: '500', price_history: historyPoints('500') }));
    const root = await openHistory({ price_history: [{ price: '500', changed_at: 'invalid' }] });
    try {
        expect(root.textContent).toContain('Не удалось загрузить историю цены');
        root.querySelector<HTMLButtonElement>('dialog .price-history__link')!.click();
        await vi.waitFor(() => expect(root.textContent).toContain('Цена пока не менялась'));
        expect(getListing).toHaveBeenCalledWith(7);
        expect(root.querySelector('.listing-price-card__price')?.textContent).toBe('500 ₽');
        expect(root.querySelector('dialog svg')).toBeNull();
    } finally {
        cleanup(root);
    }
});

it.each([historyPoints(), historyPoints('1500', '1500.00')].map(points => ({ points })))(
    'не рисует график без изменений цены ($points)', async ({ points }) => {
        const root = await openHistory({ price_history: points });
        try {
            expect(root.textContent).toContain('Цена пока не менялась');
            expect(root.querySelector('dialog svg')).toBeNull();
            expect(getListing).not.toHaveBeenCalled();
        } finally {
            cleanup(root);
        }
    },
);

it('различает изменения за один день и совпадающие метки времени', async () => {
    const points = historyPoints('1300', '1400', '1500');
    points[1].changed_at = points[0].changed_at;
    points[2].changed_at = '2026-11-10T12:01:00Z';
    const root = await openHistory({ price_history: points });
    try {
        expect(root.querySelector('time')?.textContent).toMatch(/\d{2}:01/);
        const circles = root.querySelectorAll('dialog circle');
        expect(circles[0].getAttribute('cx')).not.toBe(circles[1].getAttribute('cx'));
    } finally {
        cleanup(root);
    }
});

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

it('владелец может открыть QR с десктопа и из мобильной шапки', async () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(root, <ListingPage listing={shareListing({ is_owner: true })} similar={[]} user={null} />);

    const desktopShare = root.querySelector<HTMLButtonElement>('.listing-price-card__owner-actions .listing-price-card__share')!;
    desktopShare.click();
    await vi.waitFor(() => expect(root.querySelector('.qr-share__code')).not.toBeNull());
    root.querySelector<HTMLButtonElement>('.qr-share__close')!.click();
    await vi.waitFor(() => expect(root.querySelector('.qr-share')).toBeNull());

    const icon = root.querySelector<HTMLButtonElement>('.listing-page__share')!;
    expect(icon.getAttribute('aria-label')).toBe('Поделиться объявлением');
    expect(icon.nextElementSibling?.classList.contains('listing-page__menu')).toBe(true);

    icon.click();
    await vi.waitFor(() => expect(root.querySelector('#qr-share-title')?.textContent).toBe('Поделиться объявлением'));
    render(root, null);
});

it.each([
    ['черновика', { status: 'draft' }],
    ['объявления на проверке', { status: 'moderation' }],
    ['отклонённого объявления', { status: 'rejected', published_at: '2026-10-02T10:00:00Z' }],
    ['снятого до публикации', { status: 'closed' }],
] as [string, Partial<Listing>][])('у %s кнопок «Поделиться» нет', (_, overrides) => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(root, <ListingPage listing={shareListing({ is_owner: true, ...overrides })} similar={[]} user={null} />);

    expect(root.querySelector('.listing-page__share')).toBeNull();
    expect(root.querySelector('.listing-price-card__share')).toBeNull();
    render(root, null);
});

it('снятым после публикации объявлением можно поделиться', () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(root, <ListingPage listing={shareListing({ status: 'closed', published_at: '2026-10-02T10:00:00Z' })} similar={[]} user={null} />);

    expect(root.querySelector('.listing-page__share')).not.toBeNull();
    render(root, null);
});

it('окно с QR закрывается, пока товар добавляется в корзину', async () => {
    vi.mocked(addToCart).mockReturnValue(new Promise(() => {}));
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(root, <ListingPage listing={shareListing()} similar={[]} user={{ id: 1 } as User} />);

    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Добавить в корзину')!.click();
    root.querySelector<HTMLButtonElement>('.listing-page__share')!.click();
    await vi.waitFor(() => expect(root.querySelector('.qr-share')).not.toBeNull());

    root.querySelector<HTMLButtonElement>('.qr-share__close')!.click();
    await vi.waitFor(() => expect(root.querySelector('.qr-share')).toBeNull());
    render(root, null);
});

it('под характеристиками показывает адрес один раз и точку продавца без пометки о центре города', async () => {
    const root = document.createElement('div');
    const listing = makeListing({
        condition: 'used_good', address: 'Москва, Тверская, 12', location: { lat: 55.765, lon: 37.605 },
    });
    render(root, <ListingPage listing={listing} similar={[]} user={null} />);
    try {
        const section = root.querySelector('.listing-page__specs + .listing-location')!;
        expect(section.querySelector('h2')?.textContent).toBe('Местоположение');
        expect(section.querySelector('.listing-location__address')?.textContent).toBe(listing.address);
        expect(root.querySelector('.listing-specs')?.textContent).not.toContain('Тверская');
        expect(section.querySelector('.listing-location__note')).toBeNull();
        expect(listingPoint(listing)).toEqual({ position: [55.765, 37.605], approximate: false });
        await vi.waitFor(() => expect(section.querySelectorAll('.listing-location__marker')).toHaveLength(1));
        expect(section.querySelector('.leaflet-control-zoom-in')).toBeTruthy();
        expect(section.querySelector('.listing-location__center')).toBeTruthy();
    } finally {
        cleanup(root);
    }
});

it('показывает примерное местоположение для известного города без точки и адреса', () => {
    const root = document.createElement('div');
    const listing = makeListing({ city: 'Королёв' });
    render(root, <ListingPage listing={listing} similar={[]} user={null} />);
    expect(root.querySelector('.listing-location__address')?.textContent).toBe('Королёв');
    expect(root.querySelector('.listing-location__note')?.textContent).toContain('Примерное местоположение');
    expect(listingPoint(listing)).toEqual({ position: [55.9163, 37.8545], approximate: true });
    cleanup(root);
});

it('оставляет город и адрес без карты, если центр города неизвестен, а точка некорректна', () => {
    const root = document.createElement('div');
    const listing = makeListing({ city: 'Апрелевка', address: 'ул. Мира, 3', location: { lat: 91, lon: 0 } });
    render(root, <ListingPage listing={listing} similar={[]} user={null} />);
    expect(root.querySelector('.listing-location__address')?.textContent).toBe('Апрелевка, ул. Мира, 3');
    expect(root.querySelector('.listing-location__map')).toBeNull();
    cleanup(root);
});

it('скрывает пустой блок местоположения', () => {
    const root = document.createElement('div');
    render(root, <ListingPage listing={makeListing({ city: '', address: null })} similar={[]} user={null} />);
    expect(root.querySelector('.listing-location')).toBeNull();
    cleanup(root);
});

it('оставляет адрес видимым при сбое загрузки карты', async () => {
    const root = document.createElement('div');
    render(root, <ListingPage listing={makeListing({ address: 'ул. Тверская, 12' })} similar={[]} user={null} />);
    try {
        await vi.waitFor(() => expect(root.querySelector('.listing-location .leaflet-tile')).toBeTruthy());
        root.querySelectorAll('.listing-location .leaflet-tile').forEach(tile => {
            tile.dispatchEvent(new Event('error'));
        });
        await vi.waitFor(() => expect(root.querySelector('.listing-location__map')).toBeNull());
        expect(root.querySelector('.listing-location__address')?.textContent).toBe('Москва, ул. Тверская, 12');
        expect(root.querySelector('.listing-location [role="status"]')?.textContent).toContain('Карта временно недоступна');
    } finally {
        cleanup(root);
    }
});
