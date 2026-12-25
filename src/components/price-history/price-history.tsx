import { Component } from 'goget-vdom';
import type { Listing, ListingPricePoint } from '@/lib/api';
import { formatDay, formatPrice, logWarn } from '@/lib/core';
import { priceText } from '@/lib/listings';
import './price-history.scss';

interface Point {
    date: string;
    timestamp: number;
    kopecks: number;
    delta: number;
}

export function readHistory(history?: ListingPricePoint[]): Point[] | null {
    if (!Array.isArray(history)) return null;
    const points: Point[] = [];
    for (const item of history) {
        if (!item || typeof item.price !== 'string' || !/^\d+(\.\d{1,2})?$/.test(item.price)) return null;
        const timestamp = Date.parse(item.changed_at);
        const kopecks = Math.round(Number(item.price) * 100);
        if (!Number.isFinite(timestamp) || !Number.isSafeInteger(kopecks)) return null;
        const previous = points.at(-1);
        if (previous?.kopecks === kopecks) continue;
        points.push({
            date: item.changed_at, timestamp, kopecks,
            delta: previous ? kopecks - previous.kopecks : 0,
        });
    }
    return points;
}

const money = (kopecks: number) => `${formatPrice(Math.abs(kopecks) / 100)} ₽`;
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const clock = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

function dateLabel(points: Point[], i: number) {
    const date = new Date(points[i].timestamp);
    const sameDay = [points[i - 1], points[i + 1]].some(
        point => point && new Date(point.timestamp).toDateString() === date.toDateString(),
    );
    const year = date.getFullYear() === new Date().getFullYear() ? '' : ` ${date.getFullYear()}`;
    return formatDay(points[i].date) + year + (sameDay ? `, ${clock.format(date)}` : '');
}

function PriceChart({ points }: { points: Point[] }) {
    const prices = points.map(point => point.kopecks);
    const high = Math.max(...prices);
    const range = high - Math.min(...prices);
    const last = points.length - 1;
    const duration = points[last].timestamp - points[0].timestamp;
    const spaced = points.every((p, i) => !i || p.timestamp - points[i - 1].timestamp > duration * 0.22);
    const sameDay = new Date(points[0].timestamp).toDateString() === new Date(points[last].timestamp).toDateString();
    const positions = points.map(({ timestamp, kopecks }, i) => ({
        x: 26 + 248 * (spaced ? (timestamp - points[0].timestamp) / duration : i / last),
        y: 16 + 52 * (high - kopecks) / range,
        label: sameDay ? clock.format(timestamp) : shortDate.format(timestamp).replace('.', ''),
    }));

    return (
        <svg class="price-history__chart" viewBox="0 0 300 110" aria-hidden="true">
            <path class="price-history__grid" d="M0 4H300 M0 42H300 M0 80H300" />
            <path class="price-history__line" d={positions.map(({ x, y }, i) => i ? `H${x}V${y}` : `M${x} ${y}`).join(' ')} />
            {positions.map(({ x, y, label }, i) => (
                <g key={i}>
                    <circle cx={x} cy={y} r="3.5                                                                                                                                                       " fill={i === last ? 'currentColor' : 'white'} stroke="currentColor" stroke-width="1.5" />
                    <text class="price-history__label" x={x} y="102" text-anchor="middle">{label}</text>
                </g>
            ))}
        </svg>
    );
}

interface Props {
    listing: Listing;
    points: Point[] | null;
    onRetry: () => Promise<void>;
}

interface State {
    view: 'closed' | 'preview' | 'full';
    loading: boolean;
}

export class PriceHistory extends Component<Props, State> {
    state: State = { view: 'closed', loading: false };
    dialog: HTMLDialogElement | null = null;
    trigger: HTMLElement | null = null;

    componentDidUpdate() {
        this.syncDialog();
    }

    syncDialog = () => {
        const dialog = this.dialog;
        if (!dialog) return;
        const supported = typeof dialog.showModal === 'function';
        const modal = supported && getComputedStyle(dialog).position === 'fixed';
        const isModal = supported && dialog.matches(':modal');
        if (modal === isModal && dialog.open) return;
        if (dialog.open) dialog.close();
        if (modal) dialog.showModal();
        else dialog.open = true;
    };

    toggle = () => {
        if (this.state.view !== 'closed') return this.close();
        window.addEventListener('resize', this.syncDialog);
        document.addEventListener('click', this.outside, true);
        document.addEventListener('keydown', this.escape);
        this.setState({ view: 'preview' });
    };

    unsubscribe() {
        window.removeEventListener('resize', this.syncDialog);
        document.removeEventListener('click', this.outside, true);
        document.removeEventListener('keydown', this.escape);
    }

    componentWillUnmount() {
        this.unsubscribe();
    }

    close = () => {
        this.unsubscribe();
        this.dialog?.close?.();
        this.setState({ view: 'closed' });
        this.trigger?.focus({ preventScroll: true });
    };

    outside = (event: MouseEvent) => {
        if (!(event.target instanceof Node) || this.trigger?.contains(event.target)) return;
        if (!this.dialog?.contains(event.target) || event.target === this.dialog) this.close();
    };

    escape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') this.close();
    };

    retry = async () => {
        if (this.state.loading) return;
        this.setState({ loading: true });
        try {
            await this.props.onRetry();
        } catch (error) {
            logWarn('Не удалось загрузить историю цены', error);
        } finally {
            this.setState({ loading: false });
        }
    };

    content() {
        const { listing, points } = this.props;
        const full = this.state.view === 'full';
        if (this.state.loading) return <p role="status">Загружаем историю цены…</p>;
        if (!points) return (
            <div class="price-history__error" role="alert">
                Не удалось загрузить историю цены
                <button type="button" class="price-history__link" onClick={this.retry}>Повторить</button>
            </div>
        );

        const hasPrice = listing.is_free || listing.price !== null;
        const more = !full && points.length > 4;
        const total = points.length ? points[points.length - 1].kopecks - points[0].kopecks : 0;
        const rows = points.slice(more ? -3 : 0).reverse();
        return (
            <div>
                {full && hasPrice && (
                    <p class="price-history__summary">
                        Сейчас {priceText(listing)}
                        {total !== 0 && ` · ${total < 0 ? 'дешевле' : 'дороже'} на ${money(total)}`}
                    </p>
                )}
                {points.length < 2 && hasPrice && (
                    <p class="price-history__summary">Цена пока не менялась</p>
                )}
                {!full && points.length > 1 && <PriceChart points={points.slice(-4)} />}
                {rows.map(({ kopecks, date, delta }, index) => {
                    const i = points.length - index - 1;
                    return (
                        <div class="price-history__row" key={i}>
                            <span class="price-history__date">
                                {i === 0 && (listing.is_owner ? 'Начальная цена · ' : 'Размещено ')}
                                <time datetime={date}>{dateLabel(points, i)}</time>
                            </span>
                            <span class="price-history__values">
                                {delta !== 0 && (
                                    <span class={delta < 0 ? 'price-history__down' : 'price-history__up'}>
                                        {delta < 0 ? '−' : '+'}{money(delta)}
                                    </span>
                                )}
                                <strong>{kopecks ? money(kopecks) : 'Даром'}</strong>
                            </span>
                        </div>
                    );
                })}
                {more && (
                    <button class="price-history__link" type="button" onClick={() => this.setState({ view: 'full' })}>
                        Показать все изменения ({points.length - 1})
                    </button>
                )}
            </div>
        );
    }

    render() {
        const { view } = this.state;
        const open = view !== 'closed';
        return (
            <div class="price-history">
                <button type="button" class="price-history__link" aria-expanded={String(open)} aria-haspopup="dialog"
                    ref={el => { this.trigger = el; }} onClick={this.toggle}>
                    История цены <span aria-hidden="true">›</span>
                </button>
                {open && (
                    <dialog class={`price-history__panel price-history__panel--${view}`}
                        aria-label="История цены" onCancel={this.close}
                        ref={el => { this.dialog = el as HTMLDialogElement | null; }}>
                        <div class="price-history__body">
                            <header class="price-history__header">
                                <h2 class="price-history__title">История цены</h2>
                                <button type="button" class="price-history__close" aria-label="Закрыть" onClick={this.close}>×</button>
                            </header>
                            {this.content()}
                        </div>
                    </dialog>
                )}
            </div>
        );
    }
}
