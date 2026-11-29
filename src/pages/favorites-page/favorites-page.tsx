import { Component } from 'goget-vdom';
import { EmptyState } from '@/components/empty-state/empty-state';
import { ProductCard } from '@/components/product-card/product-card';
import { favorites, refreshFavorites } from '@/lib/favorites';
import './favorites-page.scss';

export class FavoritesPage extends Component {
    componentDidMount() {
        void refreshFavorites();
    }

    render() {
        const { status, cards } = favorites();

        return (
            <section class="favorites-page">
                <h1 class="favorites-page__title">Избранное</h1>

                {status === 'error' ? (
                    <div role="alert">
                        <EmptyState
                            card
                            title="Не удалось загрузить избранное"
                            text="Попробуйте загрузить список ещё раз."
                            action={{
                                label: 'Попробовать ещё раз',
                                onClick: () => void refreshFavorites(),
                            }}
                        />
                    </div>
                ) : status !== 'ready' ? (
                    <p role="status">Загружаем избранное…</p>
                ) : cards.size ? (
                    <div class="favorites-page__grid">
                        {Array.from(cards.values(), card => (
                            <div key={card.id}>
                                <ProductCard {...card} href={`/listing/${card.id}`} />
                                {card.status !== 'active' && (
                                    <p>{card.status === 'sold' ? 'Продано' : 'Снято с продажи'}</p>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <EmptyState
                        card
                        emoji="♡"
                        title="Пока ничего не добавлено"
                        text="Нажмите на сердечко у объявления, чтобы сохранить его здесь."
                        action={{ label: 'К объявлениям', href: '/' }}
                    />
                )}
            </section>
        );
    }
}
