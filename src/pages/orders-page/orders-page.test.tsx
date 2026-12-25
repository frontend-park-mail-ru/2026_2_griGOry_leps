import { describe, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import type { OrderSummary, Profile } from '@/lib/api';
import { OrdersPage } from './orders-page';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getMyListingsCount: async () => 0,
}));

const profile: Profile = {
    id: 7, first_name: 'Анна', email: 'anna@example.com', phone: '', email_verified: true,
    pending_email: null, phone_verified: false, city: null, about: '', avatar_url: null,
    rating: 0, reviews_count: 0, created_at: '2026-03-05T10:00:00Z',
};

const order: OrderSummary = {
    id: 28, number: 10028, title: 'Велосипед, 21 скорость', created_at: '2026-12-15T10:00:00Z',
    status: 'placed', payment_status: 'paid', can_review: false,
};

function show(orders: OrderSummary[]) {
    const root = document.createElement('div');
    render(root, <OrdersPage profile={profile} orders={orders} onLogout={vi.fn()} />);
    return root;
}

describe('OrdersPage', () => {
    it('выделяет покупки в профиле и ведёт к объявлениям без заказов', () => {
        const root = show([]);
        expect(root.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('/profile/orders');
        expect(root.querySelector('.empty-state__action')?.getAttribute('href')).toBe('/');
        expect(root.querySelector('.orders-page__list')).toBeNull();
    });

    it('открывает заказ по id и показывает отдельную ссылку на отзыв только при can_review', () => {
        const root = show([order, { ...order, id: 29, number: 10029, can_review: true }]);
        const cards = root.querySelectorAll('.orders-page__card');
        expect(cards[0].textContent).toContain('Заказ №10028');
        expect(cards[0].textContent).toContain(order.title);
        expect(cards[0].querySelector('.orders-page__review')).toBeNull();
        expect(cards[1].querySelector('.orders-page__open')?.getAttribute('href')).toBe('/orders/29');
        expect(cards[1].querySelector('.orders-page__review')?.getAttribute('href')).toBe('/orders/29#order-reviews');
    });

    it.each([
        ['cancelled', 'failed', 'Отменён'],
        ['placed', 'paid', 'Оплачен'],
        ['placed', 'on_delivery', 'Оформлен'],
        ['awaiting_payment', 'pending', 'Ожидает оплаты'],
        ['awaiting_payment', 'processing', 'Проверяем оплату'],
        ['awaiting_payment', 'failed', 'Оплата не прошла'],
    ] as const)('показывает статус для %s и %s', (status, payment, label) => {
        const root = show([{ ...order, status, payment_status: payment, title: '' }]);
        expect(root.querySelector('.orders-page__status')?.textContent).toBe(label);
        expect(root.querySelector('.orders-page__open')?.getAttribute('href')).toBe('/orders/28');
    });
});
