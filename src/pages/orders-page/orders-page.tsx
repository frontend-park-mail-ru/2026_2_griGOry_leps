import { EmptyState } from '@/components/empty-state/empty-state';
import { getOrders, type OrderSummary } from '@/lib/api';
import './orders-page.scss';

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' });

export const loadOrders = () => getOrders();

function orderStatus(order: OrderSummary): string {
    if (order.status === 'cancelled') return 'Отменён';
    if (order.status === 'awaiting_payment') return 'Ожидает оплаты';
    return order.payment_status === 'paid' ? 'Оплачен' : 'Оформлен';
}

export function OrdersPage({ orders }: { orders: OrderSummary[] }) {
    return (
        <section class="orders-page">
            <a href="/profile" data-link class="orders-page__link">К профилю</a>
            <h1>Покупки</h1>
            {orders.length === 0 ? (
                <EmptyState title="Покупок пока нет" text="Здесь появятся ваши заказы. После онлайн-оплаты можно оставить отзыв."
                    action={{ label: 'Смотреть объявления', href: '/' }} card />
            ) : (
                <>
                    <p>Отзыв о покупке можно оставить после онлайн-оплаты заказа.</p>
                    <ul class="orders-page__list" aria-label="Последние заказы">
                        {orders.map(order => (
                            <li key={order.id} class="orders-page__card">
                                <p class="orders-page__details">Заказ №{order.number} · {dateFormat.format(new Date(order.created_at))} · {orderStatus(order)}</p>
                                {order.title && <strong>{order.title}</strong>}
                                <a class="orders-page__link" href={`/orders/${order.id}${order.can_review ? '#order-reviews' : ''}`} data-link>
                                    {order.can_review ? 'Оставить отзыв' : 'Открыть заказ'}
                                </a>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}
