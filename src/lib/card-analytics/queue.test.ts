import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ApiError, prepareCardEvents, sendCardEvents, type CardEvent } from '@/lib/api';
import { createCardEventQueue, type CardEventQueue } from './queue';
import { tabSessionId } from './session';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...await importOriginal<typeof import('@/lib/api')>(),
    sendCardEvents: vi.fn(),
    prepareCardEvents: vi.fn(),
}));

const send = vi.mocked(sendCardEvents);
const prepare = vi.mocked(prepareCardEvents);

function event(id: number): CardEvent {
    return { type: 'impression', listing_id: id, source: 'home', at: '2026-12-15T10:00:00.000Z' };
}

function mouse(matches: boolean) {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches })));
}

let queue: CardEventQueue;

beforeEach(() => {
    vi.useFakeTimers();
    send.mockReset();
    send.mockResolvedValue(undefined);
    prepare.mockReset();
    mouse(true);
    queue = createCardEventQueue();
});

afterEach(() => {
    queue.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('очередь событий карточек', () => {
    it('отправляет пачку, когда набралось 20 событий', () => {
        for (let i = 1; i <= 19; i++) queue.push(event(i));
        expect(send).not.toHaveBeenCalled();

        queue.push(event(20));

        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][0].events).toHaveLength(20);
        expect(send.mock.calls[0][1]).toEqual({ keepalive: false });
    });

    it('отправляет накопленное через 5 секунд', () => {
        queue.push(event(1));

        vi.advanceTimersByTime(4999);
        expect(send).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][0].events).toEqual([event(1)]);
    });

    it('flush(true) отправляет сразу с keepalive, пустая очередь ничего не шлёт', () => {
        queue.push(event(1));
        queue.push(event(2));
        queue.push(event(3));

        queue.flush(true);

        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][0].events).toEqual([event(1), event(2), event(3)]);
        expect(send.mock.calls[0][1]).toEqual({ keepalive: true });

        queue.flush(true);
        vi.advanceTimersByTime(5000);
        expect(send).toHaveBeenCalledTimes(1);
    });

    it('в пачке есть session_id вкладки и тип указателя', () => {
        queue.push(event(1));
        queue.flush();
        mouse(false);
        queue.push(event(2));
        queue.flush();

        const [first, second] = send.mock.calls.map(([batch]) => batch);
        expect(first.session_id).toBeTruthy();
        expect(second.session_id).toBe(first.session_id);
        expect(first.pointer).toBe('mouse');
        expect(second.pointer).toBe('touch');
    });

    it('готовит запрос, как только в пачке появилось первое событие', () => {
        queue.push(event(1));
        queue.push(event(2));
        expect(prepare).toHaveBeenCalledTimes(1);

        queue.flush();
        queue.push(event(3));
        expect(prepare).toHaveBeenCalledTimes(2);
    });

    it('ошибка отправки не выбрасывается', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        send.mockRejectedValue(new ApiError(404, { reason: 'not found' }));
        queue.push(event(1));

        expect(() => queue.flush()).not.toThrow();
        await vi.runAllTimersAsync();
        expect(warn).toHaveBeenCalled();
    });
});

describe('сессия вкладки', () => {
    it('сохраняет id в sessionStorage', () => {
        const id = tabSessionId();

        expect(id).toMatch(/^[0-9a-f-]{36}$/);
        expect(sessionStorage.getItem('goget:card-analytics-session')).toBe(id);
        expect(tabSessionId()).toBe(id);
    });

    it('без sessionStorage сессия живёт в памяти', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('denied');
        });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('denied');
        });

        const id = tabSessionId();

        expect(id).toBeTruthy();
        expect(tabSessionId()).toBe(id);
    });
});
