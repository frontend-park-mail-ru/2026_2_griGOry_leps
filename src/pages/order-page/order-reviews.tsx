import { Component } from 'goget-vdom';
import { ApiError, createOrderReview, getReviewedOrderListings, type Order, type OrderItem } from '@/lib/api';

const MAX_TEXT = 500;

interface ReviewState {
    reviewed: number[];
    editing: number | null;
    rating: number;
    text: string;
    pending: boolean;
    error: string;
    status: 'loading' | 'ready' | 'error';
}

export class OrderReviews extends Component<{ order: Order }, ReviewState> {
    state: ReviewState = {
        reviewed: [], editing: null, rating: 0, text: '', pending: false, error: '', status: 'loading',
    };

    mounted = false;

    componentDidMount() {
        this.mounted = true;
        void this.load();
        if (window.location.hash === '#order-reviews') {
            requestAnimationFrame(() => {
                if (this.mounted) document.getElementById('order-reviews')?.scrollIntoView?.({ block: 'center' });
            });
        }
    }

    componentWillUnmount() {
        this.mounted = false;
    }

    load = async () => {
        this.setState({ status: 'loading' });
        try {
            const reviewed = await getReviewedOrderListings(this.props.order.id);
            if (this.mounted) this.setState({ reviewed, status: 'ready' });
        } catch {
            if (this.mounted) this.setState({ status: 'error' });
        }
    };

    open = (id: number) => {
        this.setState({ editing: id, error: '', rating: 0, text: '' });
    };

    markReviewed(id: number) {
        this.setState(({ reviewed }) => ({ reviewed: [...reviewed, id], editing: null, pending: false }));
    }

    submit = async (e: SubmitEvent) => {
        e.preventDefault();
        const { editing, rating, text, pending } = this.state;
        if (editing === null || pending || rating < 1 || rating > 5 || !text.trim()) return;

        this.setState({ pending: true, error: '' });
        try {
            await createOrderReview(this.props.order.id, { listing_id: editing, rating, text: text.trim() });
            if (this.mounted) this.markReviewed(editing);
        } catch (err) {
            if (!this.mounted) return;
            if (err instanceof ApiError && err.status === 409 && err.reason === 'review already exists') {
                this.markReviewed(editing);
                return;
            }
            this.setState({ pending: false, error: 'Не удалось отправить отзыв. Попробуйте ещё раз' });
        }
    };

    renderItem(item: OrderItem) {
        const { reviewed, editing, rating, text, pending, error } = this.state;
        return (
            <li class="order-page__review-item" key={item.listing_id}>
                <strong>{item.title}</strong>
                {reviewed.includes(item.listing_id) ? (
                    <a href={`/seller/${item.seller_id}/reviews`} data-link class="order-page__review-link">Отзыв опубликован</a>
                ) : editing === item.listing_id ? (
                    <form class="order-page__review-form" onSubmit={this.submit}>
                        <label class="order-page__review-field">
                            Оценка продавцу
                            <select
                                class="order-page__review-input"
                                required disabled={pending} value={rating ? String(rating) : ''}
                                onChange={(e: Event) => this.setState({ rating: Number((e.target as HTMLSelectElement).value) })}
                            >
                                <option value="">Выберите оценку</option>
                                {[5, 4, 3, 2, 1].map(score => <option key={score} value={String(score)}>{score} из 5</option>)}
                            </select>
                        </label>
                        <label class="order-page__review-field">
                            Отзыв
                            <textarea
                                class="order-page__review-input order-page__review-input--text"
                                required disabled={pending} maxlength={MAX_TEXT} rows={3} value={text}
                                placeholder="Расскажите, как прошла покупка"
                                onInput={(e: Event) => this.setState({ text: (e.target as HTMLTextAreaElement).value })}
                            />
                        </label>
                        {error && <p class="order-page__error" role="alert">{error}</p>}
                        <div class="order-page__review-actions">
                            <button type="submit" class="order-page__primary" disabled={pending || !rating || !text.trim()}>
                                {pending ? 'Отправляем…' : 'Опубликовать'}
                            </button>
                            <button type="button" class="order-page__secondary" disabled={pending} onClick={() => this.setState({ editing: null })}>
                                Отмена
                            </button>
                        </div>
                    </form>
                ) : (
                    <button type="button" class="order-page__secondary" disabled={pending} onClick={() => this.open(item.listing_id)}>
                        Оставить отзыв
                    </button>
                )}
            </li>
        );
    }

    render() {
        const items = this.props.order.items.filter(item => item.listing_id > 0);
        const { status } = this.state;
        return (
            <section id="order-reviews" class="order-page__reviews" aria-label="Отзывы о покупках">
                <h2>Оцените покупку</h2>
                {status === 'loading' && <p class="order-page__review-hint">Загружаем отзывы…</p>}
                {status === 'error' && (
                    <button type="button" class="order-page__secondary" onClick={this.load}>Повторить загрузку отзывов</button>
                )}
                {status === 'ready' && (
                    <ul class="order-page__review-list">{items.map(item => this.renderItem(item))}</ul>
                )}
            </section>
        );
    }
}
