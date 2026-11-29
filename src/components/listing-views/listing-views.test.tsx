import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { ListingViewsCard } from './listing-views';

describe('listing views', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-30T21:30:00Z')); // December 1 in Moscow
    });
    afterEach(() => vi.useRealTimers());

    const values = (root: HTMLElement) => [...root.querySelectorAll('li')].map((li) => Number(li.firstChild?.textContent?.replace(/\s/g, '')));

    it('shows no bars before the first view', () => {
        const root = document.createElement('div');
        render(root, <ListingViewsCard startedAt="2026-11-30" total={0} days={[]} />);
        expect(values(root)).toEqual([]);
        expect([...root.querySelectorAll('dd')].map((el) => el.textContent)).toEqual(['0', '0', '0']);
    });

    it('shows one bar per day for a new listing, including empty days', () => {
        const root = document.createElement('div');
        render(root, <ListingViewsCard startedAt="2026-11-29" total={2} days={[{ date: '2026-11-30', count: 2 }]} />);
        expect(values(root)).toEqual([0, 2, 0]);
    });

    it.each([
        [3, [1, 1, 1]],
        [10, [1, 1, 2, 1, 2, 1, 2]],
        [21, [3, 3, 3, 3, 3, 3, 3]],
        [30, [4, 4, 4, 5, 4, 4, 5]],
    ] as const)('distributes a %i-day history in month mode', async (length, expected) => {
        const days = Array.from({ length }, (_, i) => ({
            date: new Date(Date.UTC(2026, 11, 2 - length + i)).toISOString().slice(0, 10),
            count: 1,
        }));
        const root = document.createElement('div');
        render(root, <ListingViewsCard startedAt={days[0].date} total={length} days={days} />);
        root.querySelectorAll('button')[1].click();
        await Promise.resolve();
        expect(values(root)).toEqual(expected);
    });

    it('switches between the trailing week and 30 days while preserving the overall total', async () => {
        const root = document.createElement('div');
        const days = ['2026-11-01', '2026-11-02', '2026-11-24', '2026-11-25', '2026-12-01']
            .map((date) => ({ date, count: 1 }));
        render(root, <ListingViewsCard startedAt="2026-10-01" total={5} days={days} />);
        expect(values(root)).toEqual([1, 0, 0, 0, 0, 0, 1]);
        root.querySelectorAll('button')[1].click();
        await Promise.resolve();
        expect(values(root)).toEqual([1, 0, 0, 0, 0, 2, 1]);
        expect(root.querySelector('strong')?.textContent).toBe('4');
        expect(root.querySelector('.listing-views__lifetime')?.textContent).toContain('5 просмотров');
    });
});
