import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { getFavorites, getListings } from '@/lib/api';
import { setFavoritesUser, subscribeFavorites } from '@/lib/favorites';
import { FavoritesPage } from './favorites-page';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...await importOriginal<typeof import('@/lib/api')>(),
    getFavorites: vi.fn().mockResolvedValue([]),
    getListings: vi.fn().mockResolvedValue({ items: [] }),
}));

let root: HTMLElement;

beforeEach(() => {
    vi.mocked(getFavorites).mockClear();
    vi.mocked(getListings).mockClear();
    root = document.createElement('div');
});

it('предлагает войти гостю и не запрашивает избранное', () => {
    setFavoritesUser(null);
    render(root, <FavoritesPage />);

    expect(root.textContent).toContain('Войдите в аккаунт');
    expect(root.querySelector('.favorites-page__back')).toBeNull();
    expect(getFavorites).not.toHaveBeenCalled();
});

const card = {
    id: 7, title: 'Диван', price: '0.00', is_free: true, image_url: null,
    city: 'Москва', has_delivery: false, created_at: '2026-10-01T10:00:00Z',
};

it('помечает карточки избранного источником «favorites»', async () => {
    vi.mocked(getFavorites).mockResolvedValue([{ ...card, status: 'active' }]);
    const unsubscribe = subscribeFavorites(() => render(root, <FavoritesPage />));
    setFavoritesUser(1);
    render(root, <FavoritesPage />);

    await vi.waitFor(() => expect(root.querySelector('.favorites-page__grid .product-card')).not.toBeNull());
    expect(root.querySelector<HTMLElement>('.product-card')?.dataset.cardSource).toBe('favorites');
    unsubscribe();
    setFavoritesUser(null);
});

it('помечает подсказку в пустом избранном источником «favorites»', async () => {
    vi.mocked(getFavorites).mockResolvedValue([]);
    vi.mocked(getListings).mockResolvedValue({ items: [card], total: 1, limit: 1, offset: 0 });
    const unsubscribe = subscribeFavorites(() => render(root, <FavoritesPage />));
    setFavoritesUser(2);
    render(root, <FavoritesPage />);

    await vi.waitFor(() => expect(root.querySelector('.product-card')).not.toBeNull());
    expect(root.querySelector<HTMLElement>('.product-card')?.dataset.cardSource).toBe('favorites');
    expect(root.querySelector('.favorites-page__empty-mobile .guest-state__title')?.textContent).toBe('В избранном пока пусто');
    expect(root.querySelector('.favorites-page__empty-mobile .guest-state__icon svg')).not.toBeNull();
    expect(root.querySelector('.favorites-page__empty-mobile .guest-state__action')?.getAttribute('href')).toBe('/');
    expect(root.querySelector('.favorites-page__back')).toBeNull();
    unsubscribe();
    setFavoritesUser(null);
});
