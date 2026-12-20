import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { sendCardEvents, type CardEvent } from '@/lib/api';
import { startCardAnalytics } from '.';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...await importOriginal<typeof import('@/lib/api')>(),
    sendCardEvents: vi.fn(),
}));

const send = vi.mocked(sendCardEvents);

type Callback = (entries: Array<Pick<IntersectionObserverEntry, 'target' | 'isIntersecting' | 'intersectionRatio'>>) => void;

let ioCallback: Callback | null;
let observed: Set<Element>;
let visibility: DocumentVisibilityState;
let stop: (() => void) | null;

class FakeIntersectionObserver {
    constructor(callback: Callback, public options: IntersectionObserverInit) {
        ioCallback = callback;
    }

    observe(el: Element) {
        observed.add(el);
    }

    unobserve(el: Element) {
        observed.delete(el);
    }

    disconnect() {
        observed.clear();
    }
}

function mouse(matches: boolean) {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches })));
}

function start() {
    stop = startCardAnalytics();
}

function card(id: string | number, source = 'home'): HTMLElement {
    const article = document.createElement('article');
    article.className = 'product-card';
    article.dataset.adId = String(id);
    article.dataset.cardSource = source;
    article.innerHTML = `<button type="button" class="favorite-button">♡</button><h3><a class="product-card__link" href="/listing/${id}" data-link>Диван</a></h3>`;
    return article;
}

async function mount(id: string | number, source = 'home'): Promise<HTMLElement> {
    const el = card(id, source);
    document.body.appendChild(el);
    await Promise.resolve();
    return el;
}

function intersect(el: Element, ratio: number) {
    ioCallback?.([{ target: el, isIntersecting: ratio > 0, intersectionRatio: ratio }]);
}

function setVisibility(state: DocumentVisibilityState) {
    visibility = state;
    document.dispatchEvent(new Event('visibilitychange'));
}

function pointer(type: 'pointerover' | 'pointerout', target: Element, relatedTarget: Element | null, pointerType = 'mouse') {
    const event = new MouseEvent(type, { bubbles: true, relatedTarget });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    target.dispatchEvent(event);
}

function sent(): CardEvent[] {
    window.dispatchEvent(new Event('pagehide'));
    return send.mock.calls.flatMap(([batch]) => batch.events);
}

function types(): string[] {
    return sent().map((e) => e.type);
}

const preventNavigation = (e: Event) => e.preventDefault();

beforeEach(() => {
    vi.useFakeTimers();
    send.mockReset();
    send.mockResolvedValue(undefined);
    ioCallback = null;
    observed = new Set();
    visibility = 'visible';
    stop = null;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    mouse(true);
    document.addEventListener('click', preventNavigation);
});

afterEach(() => {
    stop?.();
    document.removeEventListener('click', preventNavigation);
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('показы карточек', () => {
    it('засчитывает показ через секунду видимости на половину', async () => {
        start();
        const el = await mount(7);
        expect(observed.has(el)).toBe(true);

        intersect(el, 0.5);
        vi.advanceTimersByTime(1000);

        const events = sent();
        expect(events).toEqual([{ type: 'impression', listing_id: 7, source: 'home', at: expect.any(String) }]);
        expect(new Date(events[0].at).toISOString()).toBe(events[0].at);
    });

    it('находит карточки, которые уже были на странице до старта', () => {
        const el = card(3, 'search');
        document.body.appendChild(el);
        start();

        intersect(el, 1);
        vi.advanceTimersByTime(1000);

        expect(sent()).toMatchObject([{ type: 'impression', listing_id: 3, source: 'search' }]);
    });

    it('не засчитывает показ, если карточка ушла раньше секунды', async () => {
        start();
        const el = await mount(7);

        intersect(el, 0.5);
        vi.advanceTimersByTime(999);
        intersect(el, 0);
        vi.advanceTimersByTime(1000);

        expect(sent()).toEqual([]);
    });

    it('видимость меньше половины не считается', async () => {
        start();
        const el = await mount(7);

        intersect(el, 0.4);
        vi.advanceTimersByTime(2000);

        expect(sent()).toEqual([]);
    });

    it('скрытая вкладка останавливает отсчёт, после возврата он начинается заново', async () => {
        start();
        const el = await mount(7);

        intersect(el, 0.5);
        vi.advanceTimersByTime(600);
        setVisibility('hidden');
        setVisibility('visible');
        vi.advanceTimersByTime(600);
        expect(send).not.toHaveBeenCalled();

        vi.advanceTimersByTime(400);
        expect(types()).toEqual(['impression']);
    });

    it('удалённая карточка не даёт показа', async () => {
        start();
        const el = await mount(7);

        intersect(el, 0.5);
        vi.advanceTimersByTime(500);
        el.remove();
        await Promise.resolve();
        vi.advanceTimersByTime(1000);

        expect(sent()).toEqual([]);
        expect(observed.has(el)).toBe(false);
    });

    it('та же карточка второй раз показа не даёт, новая с тем же id — даёт', async () => {
        start();
        const el = await mount(7);

        intersect(el, 0.5);
        vi.advanceTimersByTime(1000);
        intersect(el, 0);
        intersect(el, 0.5);
        vi.advanceTimersByTime(1000);

        const next = card(7);
        el.replaceWith(next);
        await Promise.resolve();
        intersect(next, 0.5);
        vi.advanceTimersByTime(1000);

        expect(types()).toEqual(['impression', 'impression']);
    });

    it('карточка, которую перерисовали под другое объявление, даёт новый показ', async () => {
        start();
        const el = await mount(7);

        intersect(el, 0.5);
        vi.advanceTimersByTime(1000);
        el.dataset.adId = '8';
        await Promise.resolve();
        expect(observed.has(el)).toBe(true);
        intersect(el, 0.5);
        vi.advanceTimersByTime(1000);

        expect(sent()).toMatchObject([
            { type: 'impression', listing_id: 7 },
            { type: 'impression', listing_id: 8 },
        ]);
    });

    it('смена объявления во время отсчёта сбрасывает отсчёт', async () => {
        start();
        const el = await mount(7);

        intersect(el, 0.5);
        vi.advanceTimersByTime(600);
        el.dataset.adId = '8';
        await Promise.resolve();
        vi.advanceTimersByTime(600);
        intersect(el, 0);
        vi.advanceTimersByTime(2000);

        expect(sent()).toEqual([]);
    });

    it('без IntersectionObserver показы не собираются, клики собираются', async () => {
        vi.stubGlobal('IntersectionObserver', undefined);
        start();
        const el = await mount(7);

        el.querySelector('a')!.click();

        expect(types()).toEqual(['click']);
    });
});

describe('наведения на карточки', () => {
    it('засчитывает каждое наведение мышью от 300 мс', async () => {
        start();
        const el = await mount(7);

        pointer('pointerover', el, document.body);
        vi.advanceTimersByTime(300);
        pointer('pointerout', el, document.body);
        pointer('pointerover', el, document.body);
        vi.advanceTimersByTime(300);
        pointer('pointerout', el, document.body);
        pointer('pointerover', el, document.body);
        vi.advanceTimersByTime(299);
        pointer('pointerout', el, document.body);
        vi.advanceTimersByTime(1000);

        expect(sent()).toMatchObject([
            { type: 'hover', listing_id: 7, source: 'home' },
            { type: 'hover', listing_id: 7, source: 'home' },
        ]);
    });

    it('переход курсора внутри карточки наведение не прерывает', async () => {
        start();
        const el = await mount(7);
        const link = el.querySelector('a')!;

        pointer('pointerover', el, document.body);
        vi.advanceTimersByTime(150);
        pointer('pointerout', el, link);
        pointer('pointerover', link, el);
        vi.advanceTimersByTime(150);

        expect(types()).toEqual(['hover']);
    });

    it('удалённая во время наведения карточка наведения не даёт', async () => {
        start();
        const el = await mount(7);

        pointer('pointerover', el, document.body);
        vi.advanceTimersByTime(100);
        el.remove();
        await Promise.resolve();
        vi.advanceTimersByTime(300);

        expect(sent()).toEqual([]);
    });

    it('скрытие вкладки сбрасывает отсчёт наведения', async () => {
        start();
        const el = await mount(7);

        pointer('pointerover', el, document.body);
        vi.advanceTimersByTime(100);
        setVisibility('hidden');
        setVisibility('visible');
        vi.advanceTimersByTime(300);

        expect(sent()).toEqual([]);
    });

    it('на устройстве без мыши наведений нет', async () => {
        mouse(false);
        start();
        const el = await mount(7);

        pointer('pointerover', el, document.body);
        vi.advanceTimersByTime(1000);

        expect(sent()).toEqual([]);
    });

    it('касание не считается наведением', async () => {
        start();
        const el = await mount(7);

        pointer('pointerover', el, document.body, 'touch');
        vi.advanceTimersByTime(1000);

        expect(sent()).toEqual([]);
    });
});

describe('клики по карточкам', () => {
    it('каждый клик и средний клик по ссылке — переход', async () => {
        start();
        const el = await mount(7, 'favorites');
        const link = el.querySelector('a')!;

        link.click();
        link.click();
        link.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 }));

        expect(sent()).toMatchObject([
            { type: 'click', listing_id: 7, source: 'favorites' },
            { type: 'click', listing_id: 7, source: 'favorites' },
            { type: 'click', listing_id: 7, source: 'favorites' },
        ]);
    });

    it('клик по «В избранное» и правой кнопкой — не переход', async () => {
        start();
        const el = await mount(7);

        el.querySelector('button')!.click();
        el.querySelector('a')!.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }));

        expect(sent()).toEqual([]);
    });

    it('карточка без числового id или с неизвестным источником игнорируется', async () => {
        start();
        const bad = await mount('abc');
        const unknown = await mount(8, 'cart');

        bad.querySelector('a')!.click();
        unknown.querySelector('a')!.click();

        expect(sent()).toEqual([]);
    });
});

describe('отправка', () => {
    it('pagehide отправляет накопленное с keepalive', async () => {
        start();
        const el = await mount(7);

        el.querySelector('a')!.click();
        window.dispatchEvent(new Event('pagehide'));

        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][1]).toEqual({ keepalive: true });
    });

    it('скрытие вкладки отправляет накопленное с keepalive', async () => {
        start();
        const el = await mount(7);

        el.querySelector('a')!.click();
        setVisibility('hidden');

        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][1]).toEqual({ keepalive: true });
    });

    it('после остановки события не собираются', async () => {
        start();
        const el = await mount(7);
        stop?.();
        stop = null;

        el.querySelector('a')!.click();

        expect(send).not.toHaveBeenCalled();
    });
});
