import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { loadHome, loadListingPage } from '@/app/loaders/listings';
import { getSavedFeed, invalidateHomeFeed } from '@/lib/listings';
import { clearUser, setUser } from '@/lib/user';
import { SearchPage } from '@/pages/search-page/search-page';
import { HomePage } from './home-page';

const root = document.createElement('div');
const user = { id: 8, email: 'buyer@example.com', first_name: 'Алиса', phone: '', email_verified: true };
const card = (id: number, title: string) => ({
    id, title, price: '500.00', city: 'Москва', created_at: '2026-11-01T10:00:00Z', image_url: null, has_delivery: false,
});
const fresh = [card(4, 'Книга'), card(3, 'Велосипед')];
const related = [card(2, 'Чайник'), card(1, 'Чашка'), ...fresh];
const titles = () => [...root.querySelectorAll('.home-products .product-card__link')].map(a => a.textContent);

function mockFeed(searchDelay?: Promise<void>) {
    let items = fresh;
    const fetch = vi.fn(async (url: string) => {
        const { pathname, searchParams } = new URL(url, location.origin);
        if (pathname === '/api/categories') return Response.json([]);
        if (pathname === '/api/search' && searchParams.get('q') === 'чайник') {
            items = related;
            if (searchDelay) await searchDelay;
            return Response.json({ items: [related[0]], total: 1 });
        }
        if (pathname === '/api/listings/2' && searchParams.get('view') === 'true') {
            items = related;
            return Response.json({ id: 2, is_owner: false, category: null });
        }
        if (pathname === '/api/listings') return Response.json({ items, total: items.length });
        throw new Error(url);
    });
    vi.stubGlobal('fetch', fetch);
    return fetch;
}

afterEach(() => {
    render(root, null);
    clearUser();
    invalidateHomeFeed();
    history.replaceState({}, '', '/');
    vi.unstubAllGlobals();
});

it('показывает гостю и новому аккаунту свежие карточки в разделе «Для вас»', async () => {
    const fetch = mockFeed();
    for (const viewer of [null, user]) {
        setUser(viewer);
        render(root, <HomePage {...await loadHome()} />);
        expect(root.querySelector('.home-feed h2')?.textContent).toBe('Для вас');
        expect(root.textContent).not.toContain('Пока нет рекомендаций');
        expect(titles()).toEqual(['Книга', 'Велосипед']);
    }
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/listings'))).toHaveLength(2);
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/listings$/), expect.objectContaining({ credentials: 'include' }));
});

it('после поиска и повторного входа показывает подборку в порядке ответа сервера', async () => {
    mockFeed();
    setUser(user);
    history.replaceState({ routerPosition: 1 }, '', '/');
    render(root, <HomePage {...await loadHome()} />);

    history.replaceState({ routerPosition: 2 }, '', '/search?q=чайник');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('a[href="/listing/2"]')).not.toBeNull());

    history.replaceState({ routerPosition: 1, scrollY: 0 }, '', '/');
    const data = await loadHome();
    render(root, <HomePage {...data} />);
    expect(titles()).toEqual(['Чайник', 'Чашка', 'Книга', 'Велосипед']);

    clearUser();
    render(root, <HomePage {...data} />);
    expect(titles()).toEqual([]);

    setUser(user);
    render(root, <HomePage {...await loadHome()} />);
    expect(titles()).toEqual(['Чайник', 'Чашка', 'Книга', 'Велосипед']);
});

it.each(['до', 'после'])('при возврате на главную %s ответа на поисковый запрос показывает свежую подборку', async timing => {
    let finishSearch!: () => void;
    const pending = new Promise<void>(resolve => { finishSearch = resolve; });
    const fetch = mockFeed(pending);
    history.replaceState({ routerPosition: 1 }, '', '/');
    render(root, <HomePage {...await loadHome()} />);

    history.replaceState({ routerPosition: 2 }, '', '/search?q=чайник');
    render(root, <SearchPage />);
    try {
        expect(fetch.mock.calls.some(([url]) => url.includes('/api/search?'))).toBe(true);
        render(root, null);
        if (timing === 'после') {
            finishSearch();
            await new Promise(resolve => setTimeout(resolve, 0));
        }
        history.replaceState({ routerPosition: 1, scrollY: 100 }, '', '/');
        render(root, <HomePage {...await loadHome()} />);
        expect(titles()).toEqual(related.map(item => item.title));
    } finally {
        finishSearch();
        await new Promise(resolve => setTimeout(resolve, 0));
    }
});

it('после просмотра объявления не заменяет свежие рекомендации сохранёнными', async () => {
    mockFeed();
    history.replaceState({ routerPosition: 1 }, '', '/');
    render(root, <HomePage {...await loadHome()} />);
    expect(titles()).toEqual(['Книга', 'Велосипед']);

    history.replaceState({ routerPosition: 2 }, '', '/listing/2');
    await loadListingPage({ id: '2' });
    render(root, null);

    history.replaceState({ routerPosition: 1, scrollY: 100 }, '', '/');
    render(root, <HomePage {...await loadHome()} />);
    expect(titles()).toEqual(related.map(item => item.title));
});

it('сохраняет ленту при просмотре своего объявления', async () => {
    mockFeed();
    history.replaceState({ routerPosition: 1 }, '', '/');
    render(root, <HomePage {...await loadHome()} />);
    const saved = getSavedFeed(1);
    expect(saved).toBeDefined();

    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ id: 4, is_owner: true }));
    await loadListingPage({ id: '4' });
    expect(getSavedFeed(1)).toBe(saved);
});
