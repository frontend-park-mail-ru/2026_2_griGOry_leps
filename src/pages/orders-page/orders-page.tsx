import type { OrderSummary, Profile } from '@/lib/api';
import { EmptyState } from '@/components/empty-state/empty-state';
import { ProfileLayout } from '@/components/profile-layout/profile-layout';
import './orders-page.scss';

const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

interface OrdersPageProps {
    profile: Profile;
    orders: OrderSummary[];
    onLogout: () => Promise<void>;
}

function orderStatus(order: OrderSummary) {
    if (order.status === 'cancelled') return { label: 'Отменён', tone: 'neutral' };
    if (order.status === 'awaiting_payment') {
        if (order.payment_status === 'processing') return { label: 'Проверяем оплату', tone: 'info' };
        if (order.payment_status === 'failed') return { label: 'Оплата не прошла', tone: 'error' };
        return { label: 'Ожидает оплаты', tone: 'waiting' };
    }
    if (order.payment_status === 'paid') return { label: 'Оплачен', tone: 'paid' };
    return { label: 'Оформлен', tone: 'info' };
}

function OrderCard({ order }: { order: OrderSummary }) {
    const status = orderStatus(order);
    const href = `/orders/${order.id}`;

    return (
        <li class="orders-page__card">
            <div class="orders-page__header">
                <div class="orders-page__details">
                    <h2 class="orders-page__number">Заказ №{order.number}</h2>
                    <time datetime={order.created_at}>{dateFormat.format(new Date(order.created_at))}</time>
                </div>
                <span class={`orders-page__status orders-page__status--${status.tone}`}>{status.label}</span>
            </div>
            <div class="orders-page__body">
                {order.title && (
                    <div class="orders-page__items">
                        <span class="orders-page__icon" aria-hidden="true">
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
                                <path d="M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5V13" />
                            </svg>
                        </span>
                        <span class="orders-page__products">{order.title}</span>
                    </div>
                )}
                <div class="orders-page__actions">
                    <a href={href} data-link class="orders-page__open" aria-label={`Открыть заказ №${order.number}`}>Открыть заказ</a>
                    {order.can_review && (
                        <a href={`${href}#order-reviews`} data-link class="orders-page__review"
                            aria-label={`Оставить отзыв о заказе №${order.number}`}>Оставить отзыв</a>
                    )}
                </div>
            </div>
        </li>
    );
}

export function OrdersPage({ profile, orders, onLogout }: OrdersPageProps) {
    return (
        <ProfileLayout profile={profile} active="orders" onLogout={onLogout}>
            <section class="orders-page">
                <h1 class="orders-page__title">Покупки</h1>
                {orders.length === 0 ? (
                    <EmptyState title="Покупок пока нет" text="Здесь появятся ваши заказы. После онлайн-оплаты можно оставить отзыв."
                        action={{ label: 'Смотреть объявления', href: '/' }} card />
                ) : (
                    <ul class="orders-page__list" aria-label="Последние заказы">
                        {orders.map(order => <OrderCard key={order.id} order={order} />)}
                    </ul>
                )}
            </section>
        </ProfileLayout>
    );
}
