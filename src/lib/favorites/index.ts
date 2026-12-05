import { ApiError, getFavorites, setFavorite, type AdCard, type FavoriteCard } from '@/lib/api';
import { showToast } from '@/lib/core';

type Status = 'idle' | 'loading' | 'ready' | 'error';

function newSession(userId: number | null) {
    return {
        userId,
        status: 'idle' as Status,
        cards: new Map<number, FavoriteCard>(),
        pending: new Set<number>(),
    };
}

let session = newSession(null);
const listeners = new Set<() => void>();

export function favorites() {
    return session;
}

export function subscribeFavorites(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function notify() {
    listeners.forEach(listener => listener());
}

export function setFavoritesUser(userId: number | null) {
    if (session.userId === userId) return;

    session = newSession(userId);
    if (userId !== null) void refreshFavorites();
    else notify();
}

export async function refreshFavorites() {
    const current = session;
    if (current.userId === null || current.status === 'loading' || current.pending.size) return;

    current.status = 'loading';
    notify();

    try {
        const cards = await getFavorites();
        if (current !== session) return;

        current.cards = new Map(cards.map(card => [card.id, card]));
        current.status = 'ready';
    } catch {
        if (current !== session) return;
        current.status = 'error';
    }

    notify();
}

export async function toggleFavorite(card: AdCard) {
    const current = session;
    if (current.userId === null || current.status !== 'ready' || current.pending.has(card.id)) return;

    const adding = !current.cards.has(card.id);
    current.pending.add(card.id);
    notify();

    try {
        await setFavorite(card.id, adding);
        if (current !== session) return;

        if (adding) {
            current.cards = new Map([[card.id, { ...card, status: 'active' }], ...current.cards]);
        } else {
            current.cards.delete(card.id);
            showToast('Объявление удалено из избранного');
        }
    } catch (error) {
        if (current !== session) return;

        const unavailable = error instanceof ApiError && (error.status === 404 || error.status === 409);
        showToast(
            unavailable ? 'Объявление уже недоступно' : 'Не удалось изменить избранное. Попробуйте ещё раз',
            'error',
        );
    } finally {
        current.pending.delete(card.id);
        if (current === session) notify();
    }
}
