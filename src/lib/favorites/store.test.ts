import { afterEach, expect, it, vi } from 'vitest';
import { getFavorites, setFavorite, type FavoriteCard } from '@/lib/api';
import { favorites, setFavoritesUser, toggleFavorite } from './index';

vi.mock('@/lib/api', async original => ({
    ...await original<typeof import('@/lib/api')>(),
    getFavorites: vi.fn(),
    setFavorite: vi.fn(),
}));

const card: FavoriteCard = {
    id: 7,
    title: 'Велосипед',
    city: 'Москва',
    has_delivery: true,
    price: '2000',
    status: 'active',
    image_url: null,
    created_at: '2026-10-01T10:00:00Z',
};

afterEach(() => {
    setFavoritesUser(null);
    vi.resetAllMocks();
});

it('восстанавливает состояние из API и защищает от повторного клика', async () => {
    vi.mocked(getFavorites).mockResolvedValueOnce([card]);
    setFavoritesUser(1);
    await vi.waitFor(() => expect(favorites().cards.has(7)).toBe(true));

    let finish!: () => void;
    vi.mocked(setFavorite).mockImplementationOnce(() => new Promise(resolve => {
        finish = resolve;
    }));

    const removing = toggleFavorite(card);
    await toggleFavorite(card);

    expect(setFavorite).toHaveBeenCalledTimes(1);
    expect(setFavorite).toHaveBeenCalledWith(7, false);
    expect(favorites().cards.has(7)).toBe(true);

    finish();
    await removing;
    expect(favorites().cards.size).toBe(0);
});

it('изолирует список нового пользователя от запоздалого ответа предыдущего', async () => {
    let finish!: (cards: FavoriteCard[]) => void;
    vi.mocked(getFavorites)
        .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
        .mockResolvedValueOnce([]);

    setFavoritesUser(1);
    setFavoritesUser(2);
    finish([card]);

    await vi.waitFor(() => expect(favorites().status).toBe('ready'));
    expect(favorites().userId).toBe(2);
    expect(favorites().cards.size).toBe(0);
});

it('при отказе сервера разрешает повторить добавление', async () => {
    vi.mocked(getFavorites).mockResolvedValueOnce([]);
    setFavoritesUser(1);
    await vi.waitFor(() => expect(favorites().status).toBe('ready'));

    vi.mocked(setFavorite)
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(undefined);

    await toggleFavorite(card);
    expect(favorites().cards.has(7)).toBe(false);
    expect(favorites().pending.size).toBe(0);

    await toggleFavorite(card);
    expect(favorites().cards.has(7)).toBe(true);
});
