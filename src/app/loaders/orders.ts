import { ApiError, getCheckoutQuote, getOrder, getOrders, isEmailNotVerified, type Order } from '@/lib/api';
import type { CheckoutData } from '@/lib/cart';
import { loadProfile } from './user';

export async function loadOrders() {
    const [profile, orders] = await Promise.all([loadProfile(), getOrders()]);
    return { profile, orders };
}

export async function loadCheckout(): Promise<CheckoutData> {
    const ids = (new URLSearchParams(location.search).get('ids') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0);
    if (!ids.length) return { problem: 'empty' };

    try {
        return { quote: await getCheckoutQuote(ids) };
    } catch (err) {
        if (err instanceof ApiError && (err.status === 409 || err.status === 400)) return { problem: 'unavailable' };
        if (isEmailNotVerified(err)) return { problem: 'unverified' };
        throw err;
    }
}

export async function loadOrder(id: string): Promise<Order | null> {
    if (!/^\d+$/.test(id)) return null;
    try {
        return await getOrder(Number(id));
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
    }
}
