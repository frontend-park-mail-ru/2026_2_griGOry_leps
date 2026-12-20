import { Component, type Child, type VNode } from 'goget-vdom';
import type { AdCard, User } from '@/lib/api';
import { getListings } from '@/lib/api';
import type { Category, Promo } from '@/lib/catalog';
import { logWarn } from '@/lib/core';
import { appendListingPage } from '@/lib/listings';
import './home-page.scss';
import { getUser, subscribe } from '@/lib/user';

import { CategoryCard } from '@/components/category-card/category-card';
import { PromoCard } from '@/components/promo-card/promo-card';
import { ProductCard } from '@/components/product-card/product-card';
import { EmptyState } from '@/components/empty-state/empty-state';

export interface ScrollSectionProps {
    title: string;
    scrollerClass: string;
    scrollKey: string;
    children?: Child;
}

class ScrollSection extends Component<ScrollSectionProps, { canPrev: boolean; canNext: boolean }> {
    state = { canPrev: false, canNext: false };

    scroller: HTMLElement | null = null;
    resizeObserver?: ResizeObserver;

    componentDidMount() {
        this.updateArrows();

        if (typeof ResizeObserver !== 'undefined' && this.scroller) {
            this.resizeObserver = new ResizeObserver(this.updateArrows);
            this.resizeObserver.observe(this.scroller);
        } else {
            window.addEventListener('resize', this.updateArrows);
        }
    }

    componentDidUpdate() {
        this.updateArrows();
    }

    componentWillUnmount() {
        this.resizeObserver?.disconnect();
        window.removeEventListener('resize', this.updateArrows);
    }

    setScroller = (el: HTMLElement | null) => {
        this.scroller = el;
    };

    updateArrows = () => {
        const scroller = this.scroller;
        if (!scroller) return;

        const canPrev = scroller.scrollLeft > 0;
        const canNext = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
        if (canPrev !== this.state.canPrev || canNext !== this.state.canNext) {
            this.setState({ canPrev, canNext });
        }
    };

    scrollPage(direction: 1 | -1) {
        this.scroller?.scrollBy({ left: direction * this.scroller.clientWidth, behavior: 'smooth' });
    }

    render() {
        const { title, scrollerClass, scrollKey, children } = this.props;
        const { canPrev, canNext } = this.state;

        return (
            <section class="home-section">
                <div class="home-section__head">
                    <h2 class="home-section__title">{title}</h2>
                    <div class="home-section__arrows">
                        <button
                            type="button"
                            class="arrow arrow--prev"
                            aria-label="Назад"
                            disabled={!canPrev}
                            onClick={() => this.scrollPage(-1)}
                        ><img class="arrow__icon" src="/img/chevron.svg" alt="" /></button>
                        <button
                            type="button"
                            class="arrow arrow--next"
                            aria-label="Вперёд"
                            disabled={!canNext}
                            onClick={() => this.scrollPage(1)}
                        ><img class="arrow__icon" src="/img/chevron.svg" alt="" /></button>
                    </div>
                </div>
                <div class={scrollerClass} data-scroll-key={scrollKey} ref={this.setScroller} onScroll={this.updateArrows}>
                    {(children as VNode[]).map((item) => (
                        <div key={item.key} class="home-section__item">{item}</div>
                    ))}
                </div>
            </section>
        );
    }
}

export interface HomeData {
    categories: Category[];
    promos: Promo[];
    products: AdCard[];
    productsTotal?: number;
    nextCursor?: string | null;
    productsError?: boolean;
}

interface FeedState {
    items: AdCard[];
    total: number;
    cursor: string | null;
    loading: boolean;
    error: boolean;
    complete: boolean;
}

const MAX_CACHED_FEEDS = 5;
const feedsByEntry = new Map<number, FeedState>();

let feedUserId = getUser()?.id ?? null;

subscribe(user => {
    const nextUserId = user?.id ?? null;
    if (nextUserId === feedUserId) return;

    feedUserId = nextUserId;
    feedsByEntry.clear();
});

function saveFeed(position: number, state: FeedState) {
    feedsByEntry.delete(position);
    feedsByEntry.set(position, state);

    if (feedsByEntry.size > MAX_CACHED_FEEDS) {
        const oldest = feedsByEntry.keys().next();
        if (!oldest.done) feedsByEntry.delete(oldest.value);
    }
}

class ProductsSection extends Component<HomeData & { isGuest: boolean }, FeedState> {
    private readonly entryPosition: number = history.state?.routerPosition ?? 0;
    constructor(props: HomeData & { isGuest: boolean }) {
        super(props);
        const saved = feedsByEntry.get(this.entryPosition);
        if (typeof history.state?.scrollY === 'number' && saved && !saved.error) {
            this.state = { ...saved, loading: false };
            return;
        }
        this.state = {
            items: props.products,
            total: props.productsTotal ?? props.products.length,
            cursor: props.nextCursor ?? null,
            loading: false,
            error: props.productsError ?? false,
            complete: !props.productsError && props.products.length >= (props.productsTotal ?? props.products.length),
        };
    }

    componentDidMount() {
        saveFeed(this.entryPosition, this.state);
    }
    private observer?: IntersectionObserver;
    private disposed = false;

    private observeEnd = (el: HTMLElement | null) => {
        this.observer?.disconnect();
        this.observer = undefined;
        if (!el || typeof IntersectionObserver === 'undefined') return;

        this.observer = new IntersectionObserver((entries, observer) => {
            if (observer === this.observer && entries.some(entry => entry.isIntersecting)) {
                void this.loadMore();
            }
        }, { rootMargin: '0px 0px 300px 0px' });

        this.observer.observe(el);
    };

    componentWillUnmount() {
        this.disposed = true;
        this.observer?.disconnect();
        this.observer = undefined;
    }

    loadMore = async () => {
        const { items, cursor, complete, loading } = this.state;
        if (this.disposed || complete || loading) return;

        this.setState({ loading: true, error: false });
        try {
            const page = await getListings(cursor ? { cursor } : { offset: items.length });
            if (this.disposed) return;

            const state = {
                ...appendListingPage(this.state.items, cursor, page),
                loading: false,
                error: false,
            };
            saveFeed(this.entryPosition, state);
            this.setState(state);
        } catch (err) {
            if (this.disposed) return;

            logWarn('Не удалось догрузить ленту:', err);
            this.setState({ loading: false, error: true });
        }
    };

    render() {
        const { items, loading, error, complete } = this.state;

        return (
            <div class="home-feed">
                <section class="home-section">
                    <div class="home-section__head">
                        <h2 class="home-section__title">
                            {this.props.isGuest ? 'Популярное сейчас' : 'Рекомендуем для вас'}
                        </h2>
                    </div>

                    <div
                        class={items.length ? 'home-products' : 'home-products home-products--empty'}
                    >
                        {items.length > 0
                            ? items.map(product => (
                                <ProductCard key={product.id} {...product} href={`/listing/${product.id}`} source="home" />
                            ))
                            : error
                                ? <EmptyState title="Не удалось загрузить объявления" text="Попробуйте ещё раз" />
                                : <EmptyState title="Товаров пока нет" text="Загляните позже — мы уже готовим новую подборку" />}
                    </div>
                </section>

                <div
                    class="home-feed-tail"
                    aria-live="polite"
                    ref={!loading && !error && !complete ? this.observeEnd : undefined}
                >
                    {loading && <span>Загружаем объявления…</span>}
                    {error && (
                        <button class="home-feed-tail__button" type="button" onClick={this.loadMore}>
                            Не удалось загрузить. Повторить
                        </button>
                    )}
                    {!loading && !error && !complete && (
                        <button class="home-feed-tail__button" type="button" onClick={this.loadMore}>
                            Показать ещё
                        </button>
                    )}
                    {!loading && !error && complete && items.length > 0 && (
                        <span>Все объявления просмотрены</span>
                    )}
                </div>
            </div>
        );
    }
}

export const HomePage = ({ categories, promos, products, productsTotal, nextCursor, productsError, user }: HomeData & { user: User | null }) => {
    const isGuest = user === null;

    return (
        <div class="home">
            {categories.length > 0 ? (
                <ScrollSection
                    title="Выберите категорию"
                    scrollerClass="home-categories"
                    scrollKey="categories"
                >
                    {categories.map((category) => (
                        <CategoryCard key={category.slug} {...category} />
                    ))}
                </ScrollSection>
            ) : (
                <section class="home-section">
                    <h2 class="home-section__title">Выберите категорию</h2>
                    <EmptyState
                        title="Категории временно недоступны"
                        text="Попробуйте обновить страницу позже"
                    />
                </section>
            )}

            <section class="home-promo">
                {promos.map((promo) => <PromoCard key={promo.title} {...promo} />)}
            </section>

            {isGuest && (
                <section class="home-empty">
                    <EmptyState
                        title="Пока нет рекомендаций для вас"
                        text="Разместите первое объявление или загляните позже — мы подберём то, что вам может понравиться"
                        action={{ label: 'Разместить объявление', href: '/listing/new' }}
                    />
                </section>
            )}

            <ProductsSection key={user?.id ?? 'guest'} categories={categories} promos={promos} products={products} productsTotal={productsTotal}
                nextCursor={nextCursor} productsError={productsError} isGuest={isGuest} />
        </div>
    );
};
