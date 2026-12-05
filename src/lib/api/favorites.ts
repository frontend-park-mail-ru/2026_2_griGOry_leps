import { ensureOk, json } from './errors';
import { request } from './request';
import type { AdCard } from './types';

export interface FavoriteCard extends AdCard {
    status: 'active' | 'closed' | 'sold';
}

export async function getFavorites(): Promise<FavoriteCard[]> {
    const page = await json<{ items: FavoriteCard[] }>(
        await request('/favorites', { cache: 'no-store' }),
    );
    return page.items;
}

export async function setFavorite(id: number, selected: boolean): Promise<void> {
    await ensureOk(await request(`/favorites/${id}`, {
        method: selected ? 'PUT' : 'DELETE',
    }));
}
