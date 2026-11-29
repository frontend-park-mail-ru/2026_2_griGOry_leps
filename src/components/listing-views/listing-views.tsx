import { Component } from 'goget-vdom';
import { ListingCard } from '@/components/listing-card/listing-card';
import { formatViews } from '@/lib/listings';
import type { Listing } from '@/lib/api';
import './listing-views.scss';

const label = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const moscowDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' });

interface ListingViewsProps {
    activity?: Listing['activity'];
    startedAt: string;
    total: number;
    days?: Listing['views_by_day'];
}

const DAY = 86_400_000;

function formatCount(count: number) {
    return count.toLocaleString('ru-RU');
}

function groupDays(days: NonNullable<Listing['views_by_day']>, startedAt: string, today: string, period: number) {
    const end = Date.parse(today);
    const first = Math.max(end - (period - 1) * DAY, Date.parse(moscowDay.format(new Date(startedAt))));
    const length = Math.round((end - first) / DAY) + 1;
    const groups = Math.max(0, Math.min(7, length));
    const counts = new Map(days.map(({ date, count }) => [date, count]));
    return Array.from({ length: groups }, (_, i) => {
        const start = first + Math.floor(i * length / groups) * DAY;
        const stop = first + (Math.floor((i + 1) * length / groups) - 1) * DAY;
        let count = 0;
        for (let day = start; day <= stop; day += DAY) {
            count += counts.get(new Date(day).toISOString().slice(0, 10)) ?? 0;
        }
        const caption = start === stop
            ? (stop === end ? 'Сегодня' : label.format(start))
            : `${label.format(start)} – ${label.format(stop)}`;
        return { start, current: stop === end, caption, count };
    });
}

export class ListingViewsCard extends Component<ListingViewsProps, { period: number }> {
    state = { period: 7 };

    render() {
        const today = moscowDay.format(new Date());
        const { total = 0, days = [], startedAt, activity } = this.props;
        const todayCount = days.find((day) => day.date === today)?.count ?? 0;
        const bars = total ? groupDays(days, startedAt, today, this.state.period) : [];
        const peak = Math.max(1, ...bars.map((bar) => bar.count));

        return (
            <ListingCard label="Просмотры">
                <div class="listing-views__header">
                    <h2 class="listing-card__title">Просмотры</h2>
                    <div class="listing-views__period" role="group" aria-label="Период статистики">
                        {[7, 30].map((period) => (
                            <button class="listing-views__option" type="button" key={period} aria-pressed={String(this.state.period === period)}
                                onClick={() => this.setState({ period })}>{period === 7 ? 'Неделя' : 'Месяц'}</button>
                        ))}
                    </div>
                </div>
                <div class="listing-views__summary">
                    <strong class="listing-views__total">{formatCount(bars.reduce((sum, bar) => sum + bar.count, 0))}</strong>
                    {todayCount > 0 && <span class="listing-views__today-count">+{formatCount(todayCount)} сегодня</span>}
                </div>
                {bars.length > 0 && (
                    <ol class="listing-views__chart" aria-label="Просмотры за выбранный период">
                        {bars.map(({ start, current, caption, count }) => (
                            <li key={start} class={current ? 'listing-views__day listing-views__day--today' : 'listing-views__day'}>
                                <span>{formatCount(count)}</span>
                                <span class="listing-views__bar" style={{ height: `${count ? Math.max(3, 72 * count / peak) : 0}px` }} aria-hidden="true" />
                                <span>{caption}</span>
                            </li>
                        ))}
                    </ol>
                )}
                <dl class="listing-views__activity">
                    <dt>В избранном у пользователей</dt><dd class="listing-views__value">{formatCount(activity?.favorites ?? 0)}</dd>
                    <dt>Написали продавцу</dt><dd class="listing-views__value">{formatCount(activity?.contacts ?? 0)}</dd>
                    <dt>Добавили в корзину</dt><dd class="listing-views__value">{formatCount(activity?.carts ?? 0)}</dd>
                </dl>
                <p class="listing-views__lifetime">Всего за всё время — {formatViews(total)}</p>
            </ListingCard>
        );
    }
}
