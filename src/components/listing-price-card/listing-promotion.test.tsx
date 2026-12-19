import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { request, type Listing } from '@/lib/api';
import { ListingPriceCard } from './listing-price-card';

vi.mock('@/lib/api/request', () => ({ request: vi.fn() }));

const root = document.createElement('div');
const plans = [
    { days: 3, price_kopecks: 9900 },
    { days: 7, price_kopecks: 19900 },
    { days: 14, price_kopecks: 34900 },
];
const payment = { payment_id: 12, listing_id: 7, duration_hours: 168, price_kopecks: 19900 };
const expires = '2099-12-17T12:00:00Z';

function open(overrides: Partial<Listing> = {}) {
    const listing = { id: 7, title: 'Велосипед', price: '125.00', status: 'active', is_owner: true, ...overrides } as Listing;
    render(root, <ListingPriceCard listing={listing} busy={false} cartError=""
        onAddToCart={vi.fn()} onBuyNow={vi.fn()} onClose={vi.fn()} onDelete={vi.fn()} />);
}

function click(label: string) {
    const button = Array.from(root.querySelectorAll('button')).find(el => el.textContent === label);
    expect(button).toBeDefined();
    button!.click();
}

afterEach(() => {
    render(root, null);
    vi.resetAllMocks();
});

it('показывает условия, позволяет повторить оплату и восстанавливает дату после перезагрузки', async () => {
    vi.mocked(request).mockResolvedValueOnce(Response.json(plans))
        .mockResolvedValueOnce(Response.json(payment))
        .mockResolvedValueOnce(Response.json({}, { status: 500 }))
        .mockResolvedValueOnce(Response.json({ ...payment, paid_at: '2099-12-10T12:00:00Z', expires_at: expires }));
    open();
    click('Продвинуть');
    await vi.waitFor(() => expect(root.textContent).toContain('7 дней'));
    expect(request).toHaveBeenCalledWith('/listings/promotion/plans');
    click('Перейти к оплате');
    await vi.waitFor(() => expect(root.textContent).toContain('Оплатить 199 ₽'));
    expect(request).toHaveBeenLastCalledWith('/listings/7/promotion/payments?days=7', { method: 'POST' });
    click('Оплатить 199 ₽');
    await vi.waitFor(() => expect(root.querySelector('[role=alert]')?.textContent).toContain('Не удалось подтвердить'));
    expect(root.textContent).not.toContain('действует до');
    click('Повторить оплату');
    await vi.waitFor(() => expect(root.textContent).toContain('Продвижение подключено'));
    click('Готово');
    await vi.waitFor(() => expect(root.querySelector('[role=dialog]')).toBeNull());
    expect(root.textContent).toContain('Продвижение действует до');
    expect(request).toHaveBeenLastCalledWith('/listings/7/promotion/payments/12/confirm', { method: 'POST' });
    const date = root.querySelector('[role=status]')?.textContent;
    expect(date).toContain('2099');
    render(root, null);
    open({ promoted_until: expires });
    expect(root.querySelector('[role=status]')?.textContent).toBe(date);
    expect(root.textContent).not.toContain('Продвинуть');
    expect(request).toHaveBeenCalledTimes(4);
});

it('предлагает продвижение только автору активного объявления без действующего продвижения', () => {
    open({ is_owner: false });
    expect(root.textContent).not.toContain('Продвинуть');
    open({ status: 'closed' });
    expect(root.textContent).not.toContain('Продвинуть');
    open({ promoted_until: '2020-01-01T00:00:00Z' });
    expect(root.textContent).toContain('Продвинуть');
});

it('отклоняет карту 0002 без подтверждения, затем принимает карту 4242', async () => {
    document.body.append(root);
    try {
        vi.mocked(request).mockResolvedValueOnce(Response.json(plans)).mockResolvedValueOnce(Response.json(payment))
            .mockResolvedValueOnce(Response.json({ ...payment, paid_at: '2099-12-10T12:00:00Z', expires_at: expires }));
        open();
        click('Продвинуть');
        await vi.waitFor(() => expect(root.textContent).toContain('К оплате 199 ₽'));
        click('Перейти к оплате');
        await vi.waitFor(() => expect(root.querySelectorAll('input[name=promotion-card]')).toHaveLength(2));
        root.querySelector<HTMLInputElement>('input[value="0002"]')!.click();
        click('Оплатить 199 ₽');
        await vi.waitFor(() => expect(root.textContent).toContain('Проверяем оплату'));
        expect(root.querySelector<HTMLButtonElement>('.promotion__actions button')!.disabled).toBe(true);
        await vi.waitFor(() => expect(root.textContent).toContain('Оплата не прошла'), { timeout: 2000 });
        expect(request).toHaveBeenCalledTimes(2);
        root.querySelector<HTMLInputElement>('input[value="4242"]')!.click();
        click('Повторить оплату');
        await vi.waitFor(() => expect(root.textContent).toContain('Продвижение подключено'));
        expect(request).toHaveBeenCalledTimes(3);
    } finally {
        root.remove();
    }
});

it.each(plans)('передаёт на оплату выбранный срок $days дн.', async ({ days, price_kopecks }) => {
    document.body.append(root);
    try {
        vi.mocked(request).mockResolvedValueOnce(Response.json(plans))
            .mockResolvedValueOnce(Response.json({ ...payment, duration_hours: days * 24, price_kopecks }));
        open();
        click('Продвинуть');
        await vi.waitFor(() => expect(root.querySelectorAll('[name=promotion-plan]')).toHaveLength(3));
        expect(root.querySelector<HTMLInputElement>('[name=promotion-plan]:checked')?.value).toBe('7');
        root.querySelector<HTMLInputElement>(`[name=promotion-plan][value="${days}"]`)!.click();
        const price = `${price_kopecks / 100} ₽`;
        await vi.waitFor(() => expect(root.querySelector('.promotion__total')?.textContent).toBe(`К оплате ${price}`));
        expect(request).toHaveBeenCalledTimes(1);
        click('Перейти к оплате');
        await vi.waitFor(() => expect(root.textContent).toContain(`Оплатить ${price}`));
        expect(request).toHaveBeenLastCalledWith(`/listings/7/promotion/payments?days=${days}`, { method: 'POST' });
    } finally {
        root.remove();
    }
});
