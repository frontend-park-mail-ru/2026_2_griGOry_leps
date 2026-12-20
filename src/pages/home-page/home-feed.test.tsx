import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { loadHome } from '@/app/loaders/listings';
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

function mockFeed() {
    let items = fresh;
    const fetch = vi.fn(async (url: string) => {
        const { pathname, searchParams } = new URL(url, location.origin);
        if (pathname === '/api/categories') return Response.json([]);
        if (pathname === '/api/search' && searchParams.get('q') === 'чайник') {
            items = related;
            return Response.json({ items: [related[0]], total: 1 });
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
