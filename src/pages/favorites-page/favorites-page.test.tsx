import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { getFavorites, getListings } from '@/lib/api';
import { setFavoritesUser } from '@/lib/favorites';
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
