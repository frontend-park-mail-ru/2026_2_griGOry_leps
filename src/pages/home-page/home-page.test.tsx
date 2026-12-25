import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'goget-vdom';
import type { AdCard } from '@/lib/api';
import { mockPromos } from '@/lib/catalog';
import { HomePage } from './home-page';
import { clearUser, setUser } from '@/lib/user';

const api = vi.hoisted(() => ({ getListings: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    ...api,
}));

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

let root: HTMLElement;

beforeEach(() => {
    vi.clearAllMocks();
    history.replaceState({}, '', '/');
    root = document.createElement('div');
    document.body.innerHTML = '';
    document.body.appendChild(root);
});

const product = (id: number): AdCard => ({
    id, title: 'Велосипед', price: '15000.00', image_url: null, city: 'Москва', has_delivery: false, created_at: '2026-11-01T10:00:00Z',
});

const categories = [
    { slug: 'auto', name: 'Авто', image: '/img/categories/auto.jpg', subcategories: [] },
    { slug: 'pets', name: 'Животные', image: '/img/categories/pets.jpg', subcategories: [] },
];

describe('HomePage', () => {
    it('первая плашка ведёт в категорию «Работа и подработка»', () => {
        render(root, <HomePage categories={categories} promos={mockPromos} products={[]} />);

        const banner = root.querySelector('.home-promo > a[data-link]:first-child');
        expect(banner?.getAttribute('href')).toBe('/category/jobs');
        expect(banner?.querySelector('.promo-card__title')?.textContent).toBe('Работа и подработка');
        expect(banner?.querySelector('img')?.getAttribute('src')).toBe('/img/promo/jobs.png');
    });

    it('показывает баннер «Бизнес 360» со ссылкой на категорию', () => {
        render(root, <HomePage categories={categories} promos={mockPromos} products={[]} />);

        const banner = root.querySelector('.home-promo a[data-link][href="/category/biznes"]');
        expect(banner?.querySelector('.promo-card__title')?.textContent).toBe('Бизнес 360');
        expect(banner?.querySelector('img')?.getAttribute('src')).toBe('/img/promo/biznes.png');
    });

    it('баннер «Сезон путешествий» ведёт в категорию жилья для путешествий', () => {
        render(root, <HomePage categories={categories} promos={mockPromos} products={[]} />);

        const banner = root.querySelector('.home-promo a[data-link][href="/category/rent"]');
        expect(banner?.querySelector('.promo-card__title')?.textContent).toBe('Сезон путешествий');
    });

    it('оборачивает каждую карточку карусели в элемент home-section__item', () => {
        render(root, <HomePage categories={categories} promos={[]} products={[]} />);

        expect(root.querySelectorAll('.home-categories > .home-section__item > .category-card')).toHaveLength(2);
        expect(root.querySelectorAll('.home-products--empty > .empty-state')).toHaveLength(1);
    });

    it('размечает заголовки секций и иконки стрелок элементами блоков', () => {
        render(root, <HomePage categories={categories} promos={[]} products={[]} />);

        expect(root.querySelector('.home-section__title')?.textContent).toBe('Выберите категорию');
        expect(root.querySelectorAll('.arrow__icon')).toHaveLength(2);
    });

    it('ведёт каждую карточку ленты на страницу объявления', () => {
        render(root, <HomePage categories={categories} promos={[]} products={[product(7), product(9)]} />);

        const hrefs = [...root.querySelectorAll('.home-products a[data-link]')].map((a) => a.getAttribute('href'));
        expect(hrefs).toEqual(['/listing/7', '/listing/9']);
    });

    it('помечает карточки ленты источником «home»', () => {
        render(root, <HomePage categories={categories} promos={[]} products={[product(7), product(9)]} />);

        const sources = [...root.querySelectorAll<HTMLElement>('.home-products .product-card')].map((card) => card.dataset.cardSource);
        expect(sources).toEqual(['home', 'home']);
    });

    it('помечает карусели ключами прокрутки', () => {
        render(root, <HomePage categories={categories} promos={[]} products={[product(7)]} />);

        expect(root.querySelector<HTMLElement>('.home-categories')?.dataset.scrollKey).toBe('categories');
        expect(root.querySelector('.home-products[data-scroll-key]')).toBeNull();
    });

    it('сохраняет пять последних лент с учётом возвратов', () => {
        function visit(position: number, id: number, back = false) {
            render(root, null);
            const state = back ? { routerPosition: position, scrollY: 500 } : { routerPosition: position };
            history.replaceState(state, '', '/');
            render(root, <HomePage categories={categories} promos={[]} products={[product(id)]} />);
            return root.querySelector('.home-products a[data-link]')?.getAttribute('href');
        }

        visit(1, 11);
        visit(2, 22);
        visit(3, 33);
        visit(4, 44);
        visit(5, 55);
        expect(visit(1, 99, true)).toBe('/listing/11');
        visit(6, 66);
        expect(visit(1, 99, true)).toBe('/listing/11');
        expect(visit(2, 99, true)).toBe('/listing/99');
    });

    it('после выхода из аккаунта не восстанавливает прежнюю ленту', () => {
        const user = { id: 7, email: 'a@example.com', first_name: 'Алиса', phone: '', email_verified: true };
        setUser(user);
        try {
            history.replaceState({ routerPosition: 7 }, '', '/');
            render(root, <HomePage categories={categories} promos={[]} products={[product(11)]} viewerId={user.id} />);
            render(root, null);
        } finally {
            clearUser();
        }

        history.replaceState({ routerPosition: 7, scrollY: 500 }, '', '/');
        render(root, <HomePage categories={categories} promos={[]} products={[product(22)]} />);
        expect(root.querySelector('.home-products a[data-link]')?.getAttribute('href')).toBe('/listing/22');
    });

    it('догружает страницу по курсору без повторных карточек', async () => {
        api.getListings.mockResolvedValue({
            items: [product(2), product(3)], total: 3, limit: 24, offset: 0,
        });
        render(root, <HomePage categories={categories} promos={[]} products={[product(1), product(2)]}
            productsTotal={3} nextCursor="cursor-1" />);

        root.querySelector<HTMLButtonElement>('.home-feed-tail button')!.click();
        await tick();

        expect(api.getListings).toHaveBeenCalledWith({ cursor: 'cursor-1' });
        expect([...root.querySelectorAll('.home-products a[data-link]')].map((a) => a.getAttribute('href')))
            .toEqual(['/listing/1', '/listing/2', '/listing/3']);
        expect(root.querySelector('.home-feed-tail')?.textContent).toContain('Все объявления просмотрены');

        render(root, <div />);
        history.replaceState({ routerPosition: 0, scrollY: 500 }, '', '/');
        render(root, <HomePage categories={categories} promos={[]} products={[product(1)]}
            productsTotal={3} nextCursor="cursor-1" />);
        expect(root.querySelectorAll('.home-products a[data-link]')).toHaveLength(3);
    });

    it('запрашивает страницу один раз при автоподгрузке и нажатии кнопки', async () => {
        let reachEnd: () => void = () => { throw new Error('Наблюдатель ещё не подключён'); };
        const observe = vi.fn();

        class Observer {
            observe = observe;
            disconnect = vi.fn();

            constructor(callback: IntersectionObserverCallback) {
                const entry = { isIntersecting: true } as IntersectionObserverEntry;
                reachEnd = () => callback([entry], this as unknown as IntersectionObserver);
            }
        }

        vi.stubGlobal('IntersectionObserver', Observer);
        try {
            api.getListings.mockResolvedValue({
                items: [product(1), product(2)], total: 2, limit: 24, offset: 0,
            });
            render(root, <HomePage categories={categories} promos={[]} products={[product(1)]}
                productsTotal={2} nextCursor="cursor-1" />);

            expect(observe).toHaveBeenCalledWith(root.querySelector('.home-feed-tail'));
            reachEnd();
            expect(api.getListings).toHaveBeenCalledTimes(1);

            root.querySelector<HTMLButtonElement>('.home-feed-tail button')!.click();
            await tick();

            expect(api.getListings).toHaveBeenCalledTimes(1);
            expect(api.getListings).toHaveBeenCalledWith({ cursor: 'cursor-1' });
            expect(root.querySelectorAll('.home-products a[data-link]')).toHaveLength(2);
        } finally {
            render(root, null);
            vi.unstubAllGlobals();
        }
    });

    it('показывает ошибку догрузки и повторяет запрос', async () => {
        api.getListings.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
            items: [product(2)], total: 2, limit: 24, offset: 0,
        });
        render(root, <HomePage categories={categories} promos={[]} products={[product(1)]}
            productsTotal={2} nextCursor="cursor-1" />);

        root.querySelector<HTMLButtonElement>('.home-feed-tail button')!.click();
        await tick();
        expect(root.querySelector('.home-feed-tail')?.textContent).toContain('Повторить');
        root.querySelector<HTMLButtonElement>('.home-feed-tail button')!.click();
        await tick();
        expect(root.querySelectorAll('.home-products a[data-link]')).toHaveLength(2);
        expect(api.getListings).toHaveBeenCalledTimes(2);
    });
});
