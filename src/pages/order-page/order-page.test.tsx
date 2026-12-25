import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { ApiError, type Order } from '@/lib/api';
import { OrderPage } from './order-page';

const api = vi.hoisted(() => ({
    getOrder: vi.fn(),
    payOrder: vi.fn(),
    getCart: vi.fn(),
    getReviewedOrderListings: vi.fn(),
    createOrderReview: vi.fn(),
    resendVerification: vi.fn(),
}));

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    ...api,
}));

function order(overrides: Partial<Order> = {}, payment: Partial<Order['payment']> = {}): Order {
    return {
        id: 5,
        number: 10005,
        status: 'awaiting_payment',
        pay_until: new Date(Date.now() + 30 * 60_000).toISOString(),
        items: [],
        totals: { items: '1000.00', delivery: '0.00', total: '1000.00' },
        delivery: { by_seller: [], address_text: null },
        payment: { method: 'card', status: 'processing', confirmation_url: null, ...payment },
        created_at: new Date().toISOString(),
        ...overrides,
    } as Order;
}

let root: HTMLElement;

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    api.getCart.mockResolvedValue({ items_count: 1, groups: [] });
    api.getReviewedOrderListings.mockResolvedValue([]);
    api.createOrderReview.mockResolvedValue(undefined);
    root = document.createElement('div');
    document.body.innerHTML = '';
    document.body.appendChild(root);
});

afterEach(() => {
    render(root, null);
    vi.useRealTimers();
});

describe('OrderPage', () => {
    it('публикует отзыв о товаре оплаченного заказа', async () => {
        render(root, <OrderPage order={order({
            status: 'placed', pay_until: null,
            items: [{ listing_id: 294, seller_id: 31, title: 'Спальник', price: '4200.00', image_url: null }],
        }, { status: 'paid' })} />);
        await vi.advanceTimersByTimeAsync(0);

        root.querySelector<HTMLButtonElement>('.order-page__review-item button')!.click();
        await vi.advanceTimersByTimeAsync(0);
        const rating = root.querySelector<HTMLSelectElement>('.order-page__review-field select')!;
        rating.value = '5';
        rating.dispatchEvent(new Event('change', { bubbles: true }));
        const text = root.querySelector<HTMLTextAreaElement>('.order-page__review-field textarea')!;
        text.value = 'Вещь как на фото';
        text.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(0);
        root.querySelector<HTMLFormElement>('.order-page__review-form')!
            .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await vi.advanceTimersByTimeAsync(0);

        expect(api.createOrderReview).toHaveBeenCalledWith(5, { listing_id: 294, rating: 5, text: 'Вещь как на фото' });
        expect(root.querySelector('.order-page__review-link')?.getAttribute('href')).toBe('/seller/31/reviews');
    });

    it('обновляет счётчик корзины, когда заказ стал оформленным', async () => {
        api.getOrder.mockResolvedValue(order({ status: 'placed', pay_until: null }, { status: 'paid' }));
        render(root, <OrderPage order={order()} />);
        expect(api.getCart).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(2000);

        expect(api.getCart).toHaveBeenCalledTimes(1);
    });

    it('обновляет счётчик один раз, если заказ уже оформлен', async () => {
        render(root, <OrderPage order={order({ status: 'placed', pay_until: null }, { method: 'cod', status: 'on_delivery' })} />);
        await vi.advanceTimersByTimeAsync(5000);

        expect(api.getCart).toHaveBeenCalledTimes(1);
        expect(api.getOrder).not.toHaveBeenCalled();
    });

    it('если покупатель вернулся без оплаты, даёт перейти к оплате и не опрашивает бэк', async () => {
        api.payOrder.mockResolvedValue(order({}, { status: 'pending', confirmation_url: 'http://api.test/pay/abc' }));
        const assign = vi.fn();
        vi.stubGlobal('location', { ...window.location, assign });
        render(root, <OrderPage order={order({}, { status: 'pending', confirmation_url: 'http://api.test/pay/old' })} />);

        expect(root.querySelector('.order-status__title')?.textContent).toBe('Заказ ждёт оплаты');
        await vi.advanceTimersByTimeAsync(10_000);
        expect(api.getOrder).not.toHaveBeenCalled();

        root.querySelector<HTMLButtonElement>('.order-page__primary')!.click();
        await vi.advanceTimersByTimeAsync(0);

        expect(api.payOrder).toHaveBeenCalledWith(5, 'card');
        expect(assign).toHaveBeenCalledWith('http://api.test/pay/abc');
        vi.unstubAllGlobals();
    });

    it('когда время на оплату вышло, перезапрашивает заказ и показывает отмену', async () => {
        api.getOrder.mockResolvedValue(order({ status: 'cancelled', pay_until: null }, { status: 'failed' }));
        render(root, <OrderPage order={order({ pay_until: new Date(Date.now() + 3000).toISOString() }, { status: 'failed' })} />);

        await vi.advanceTimersByTimeAsync(5000);

        expect(api.getOrder).toHaveBeenCalledTimes(1);
        expect(root.querySelector('.order-status__title')?.textContent).toBe('Заказ отменён');
    });

    it('на 403 email not verified при повторной оплате просит подтвердить почту', async () => {
        api.payOrder.mockRejectedValue(new ApiError(403, { reason: 'email not verified' }));
        render(root, <OrderPage order={order({}, { status: 'failed' })} />);

        root.querySelector<HTMLButtonElement>('.order-page__primary')!.click();
        await vi.advanceTimersByTimeAsync(0);

        expect(root.querySelector('.order-page__error')?.textContent).toBe('Подтвердите почту, чтобы оформить заказ');

        api.resendVerification.mockResolvedValue('ivan@mail.ru');
        root.querySelector<HTMLButtonElement>('.order-page__error ~ .order-page__secondary')!.click();
        await vi.advanceTimersByTimeAsync(0);

        expect(api.resendVerification).toHaveBeenCalledTimes(1);
    });
});
