import { Component } from 'goget-vdom';
import { loginUrl } from 'goget-router';
import { getListings, type AdCard } from '@/lib/api';
import { EmptyState } from '@/components/empty-state/empty-state';
import { ProductCard } from '@/components/product-card/product-card';
import { favorites, refreshFavorites } from '@/lib/favorites';
import './favorites-page.scss';

class SuggestedFavorite extends Component<object, { card?: AdCard }> {
    state: { card?: AdCard } = {};
    mounted = false;

    async componentDidMount() {
        this.mounted = true;
        const page = await getListings({ limit: 1 }).catch(() => null);
        if (this.mounted && page?.items[0]) this.setState({ card: page.items[0] });
    }

    componentWillUnmount() {
        this.mounted = false;
    }

    render() {
        const { card } = this.state;
        return card ? <section>
            <h2 class="favorites-page__subtitle">Возможно, вам понравится</h2>
            <div class="favorites-page__grid"><ProductCard {...card} href={`/listing/${card.id}`} source="favorites" /></div>
        </section> : null;
    }
}

export class FavoritesPage extends Component {
    componentDidMount() {
        void refreshFavorites();
    }

    render() {
        const { status, cards, userId } = favorites();

        return (
            <section class="favorites-page">
                <div class="favorites-page__head">
                    {userId !== null && <a class="favorites-page__back" href="/" data-link aria-label="На главную">←</a>}
                    <h1 class="favorites-page__title">Избранное</h1>
                </div>

                {userId === null ? (
                    <div class="favorites-page__guest">
                        <EmptyState title="Войдите в аккаунт" text="Избранное сохранится в аккаунте и будет доступно на любом устройстве"
                            action={{ label: 'Войти', href: loginUrl() }} />
                    </div>
                ) : status === 'error' ? (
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
                            <div key={card.id} class={card.status === 'active' ? undefined : 'favorites-page__unavailable'}>
                                <ProductCard {...card} href={`/listing/${card.id}`} source="favorites"
                                    availabilityLabel={card.status === 'active' ? undefined : card.status === 'sold' ? 'Продано' : 'Снято с продажи'} />
                            </div>
                        ))}
                    </div>
                ) : (
                    <>
                        <EmptyState
                            emoji="♡"
                            title="В избранном пока пусто"
                            text="Нажмите на сердечко у объявления, чтобы сохранить его здесь."
                            action={{ label: 'Смотреть объявления', href: '/' }}
                        />
                        <SuggestedFavorite />
                    </>
                )}
            </section>
        );
    }
}
