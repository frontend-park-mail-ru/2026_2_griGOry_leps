import { Component } from 'goget-vdom';
import { navigate } from 'goget-router';
import { trackFeedInterest } from '@/lib/listings';
import { ProductCard } from '@/components/product-card/product-card';
import { ApiError, getListings, searchListings, type AdCard, type SearchFilters, type SearchSettings } from '@/lib/api';
import { searchSettings, refreshSearchSettings, isPriceSort, queryLength, resetPriceSort, wasPriceSortReset } from '@/lib/search';
import './search-page.scss';
import { SearchFilterForm } from './search-filter-form';
import { Breadcrumbs } from '@/components/breadcrumbs/breadcrumbs';
import { Button } from '@/components/button/button';
import { plural } from '@/lib/core';
import { validatePrices } from './search-price';
import { isMapView, searchResultsUrl } from './filter-navigation';
import { SearchMap, savedMap } from './search-map';

interface SearchPageProps {
    query: string;
    page: number;
    filters: SearchFilters;
    settings: SearchSettings | null;
}

type SearchPageState =
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'too-long' }
    | { status: 'ready'; map?: boolean; items: AdCard[]; total: number; suggestion?: AdCard };

const pageSize = 24;
function getEmptyMessage(query: string, page: number, filters: SearchFilters): string {
    if (page > 1) return 'На этой странице объявлений нет.';
    if (Object.keys(filters).some(key => key !== 'sort')) {
        return 'По выбранным фильтрам ничего не найдено. Попробуйте изменить условия.';
    }
    if (query) return 'Ничего не найдено. Попробуйте другой запрос.';
    return 'Опубликованных объявлений пока нет.';
}

function readSearchFilters(params: URLSearchParams): SearchFilters {
    const filters: SearchFilters = {};

    const categoryIds = (params.get('category_ids') ?? '')
        .split(',')
        .map(value => Number(value.trim()))
        .filter(id => Number.isSafeInteger(id) && id > 0);

    if (categoryIds.length > 0) {
        filters.category_ids = [...new Set(categoryIds)];
    } else {
        const category = Number(params.get('category_id'));
        if (Number.isSafeInteger(category) && category > 0) {
            filters.category_id = category;
        }
    }

    const city = params.get('city')?.trim();
    if (city) filters.city = city;

    const min = params.get('price_min')?.trim().replace(',', '.') ?? '';
    const max = params.get('price_max')?.trim().replace(',', '.') ?? '';
    const { priceMinError, priceMaxError } = validatePrices(min, max);

    if (!priceMinError && !priceMaxError) {
        if (min) filters.price_min = min;
        if (max) filters.price_max = max;
    }

    const delivery = params.get('has_delivery');
    if (delivery === 'true' || delivery === 'false') {
        filters.has_delivery = delivery === 'true';
    }

    const sort = params.get('sort');
    if (sort === 'newest' || sort === 'price_asc' || sort === 'price_desc') {
        filters.sort = sort;
    }

    return filters;
}

export function SearchPage() {
    const params = new URLSearchParams(location.search);
    const query = (params.get('q') ?? '').trim();
    const requestedPage = Number(params.get('page') ?? '1');
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;

    return (
        <SearchResults
            key={`${query}:${page}`}
            query={query}
            page={page}
            filters={readSearchFilters(params)}
            settings={searchSettings()}
        />
    );
}

class SearchResults extends Component<SearchPageProps, SearchPageState> {
    state: SearchPageState = { status: 'loading' };

    private requestId = 0;
    private requestedFilters = '';
    private requestedPriceSort = true;
    private requestedLimit: number | null = null;

    componentDidMount() {
        void this.load();
    }

    componentDidUpdate() {
        const limit = this.props.settings?.max_query_length ?? null;
        if (JSON.stringify(this.props.filters) !== this.requestedFilters
            || (isPriceSort(this.props.filters.sort)
                && (this.props.settings?.price_sort_enabled ?? true) !== this.requestedPriceSort)
            || (limit !== this.requestedLimit
                && (this.state.status === 'too-long' || (limit !== null && queryLength(this.props.query) > limit)))) {
            void this.load();
        }
    }

    componentWillUnmount() {
        this.requestId++;
    }

    load = async () => {
        const id = ++this.requestId;
        if (location.pathname !== '/search') return;
        const url = searchResultsUrl();
        const { query, page, filters, settings } = this.props;

        this.requestedFilters = JSON.stringify(filters);
        this.requestedPriceSort = settings?.price_sort_enabled ?? true;
        this.requestedLimit = settings?.max_query_length ?? null;

        if (isPriceSort(filters.sort) && settings?.price_sort_enabled === false) {
            resetPriceSort();
            return;
        }

        if (this.requestedLimit !== null && queryLength(query) > this.requestedLimit) {
            this.setState({ status: 'too-long' });
            return;
        }

        const saved = id === 1 && isMapView() && savedMap();
        if (saved) {
            this.setState({ status: 'ready', map: true, items: saved.items, total: saved.total });
            return;
        }

        if (this.state.status !== 'loading') {
            this.setState({ status: 'loading' });
        }

        try {
            const request = searchListings({
                q: query,
                limit: pageSize,
                offset: (page - 1) * pageSize,
                filters,
            });
            const result = await (query && page === 1 ? trackFeedInterest(request) : request);

            if (id === this.requestId && searchResultsUrl() === url) {
                this.setState({
                    status: 'ready',
                    map: isMapView(),
                    items: result.items,
                    total: result.total,
                    suggestion: undefined,
                });
                if (!result.items.length && page === 1 && (query || Object.keys(filters).length)) {
                    const words = query.split(/\s+/);
                    const broaderQuery = words.length > 1 ? words[0] : undefined;
                    const alternatives = await getListings({ q: broaderQuery, category_id: filters.category_id, limit: 1 })
                        .catch(() => null);
                    if (id === this.requestId && searchResultsUrl() === url && alternatives?.items[0]) {
                        this.setState({ status: 'ready', items: result.items, total: result.total, suggestion: alternatives.items[0] });
                    }
                }
            }
        } catch (err) {
            if (id !== this.requestId ||searchResultsUrl() !== url) return;
            if (err instanceof ApiError && err.status === 403 && err.reason === 'price sorting disabled') {
                resetPriceSort();
                void refreshSearchSettings();
            } else if (err instanceof ApiError && err.status === 400 && err.field === 'q') {
                this.setState({ status: 'too-long' });
                void refreshSearchSettings();
            } else {
                this.setState({ status: 'error' });
            }
        }
    };

    setView = (map: boolean) => {
        const url = new URL(location.href);
        if (map) url.searchParams.set('view', 'map');
        else url.searchParams.delete('view');
        history.replaceState(history.state, '', url);
        this.setState({ map });
    };

    pageUrl(page: number) {
        const params = new URLSearchParams(location.search);

        if (page > 1) {
            params.set('page', String(page));
        } else {
            params.delete('page');
        }

        const search = params.toString();
        return search ? `/search?${search}` : '/search';
    }

    handleSubmit = (event: Event) => {
        event.preventDefault();
        const params = new URLSearchParams();
        new FormData(event.currentTarget as HTMLFormElement).forEach((value, name) => {
            const text = String(value).trim();
            if (text) params.set(name, text);
        });
        if (isMapView()) params.set('view', 'map');
        navigate(params.size ? `/search?${params}` : '/search');
    };

    render() {
        const { query, page, settings } = this.props;
        const state = this.state;
        const maxQueryLength = settings?.max_query_length ?? null;

        return (
            <section class="search-page">
                <Breadcrumbs flush strong items={[
                    { label: 'Главная', href: '/' },
                    { label: 'Поиск' },
                ]} />

                <h1 class="search-page__title search-page__desktop">
                    {query ? `«${query}»` : 'Все объявления'}
                </h1>
                <h1 class="search-page__mobile-title">Поиск</h1>
                <form class="search-page__form" action="/search" role="search" onSubmit={this.handleSubmit}>
                    {Object.entries(this.props.filters).map(([name, value]) => (
                        <input key={name} type="hidden" name={name} value={String(value)} />
                    ))}
                    <input class="search-page__input" type="search" name="q" value={query} placeholder="Поиск объявлений" aria-label="Поиск объявлений" enterkeyhint="search" />
                    <button class="search-page__clear" type="button" aria-label="Очистить запрос" onClick={(event: Event) => {
                        const input = (event.currentTarget as HTMLButtonElement).form?.elements.namedItem('q') as HTMLInputElement;
                        input.value = '';
                        input.focus();
                    }}>×</button>
                </form>

                {state.status === 'ready' && (
                    <p class="search-page__count">
                        {`Найдено ${state.total} ${plural(state.total, ['объявление', 'объявления', 'объявлений'])}`}
                        {this.props.filters.city && ` · ${this.props.filters.city}`}
                    </p>
                )}
                {wasPriceSortReset() && (
                    <p class="search-page__notice" role="status">
                        Сортировка по цене сейчас недоступна — показываем сначала новые.
                    </p>
                )}
                <div class="search-page__toolbar">
                    <SearchFilterForm query={query} filters={this.props.filters} />
                    {state.status === 'ready' && state.items.length > 0 && (
                        <div class="search-page__view" role="group" aria-label="Вид результатов">
                            <button type="button" class="search-page__mode" aria-pressed={String(!state.map)} onClick={() => this.setView(false)}>
                                <svg class="search-page__mode-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5h10M7 10h10M7 15h10M3 5h.5M3 10h.5M3 15h.5" /></svg>
                                Список
                            </button>
                            <button type="button" class="search-page__mode" aria-pressed={String(!!state.map)} onClick={() => this.setView(true)}>
                                <svg class="search-page__mode-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="m2 5 5-2 6 2 5-2v12l-5 2-6-2-5 2zM7 3v12M13 5v12" /></svg>
                                Карта
                            </button>
                        </div>
                    )}
                </div>
                {state.status === 'loading' && (
                    <p role="status">Ищем объявления…</p>
                )}

                {state.status === 'error' && (
                    <div class="search-page__empty" role="alert">
                        <p>Не удалось загрузить объявления.</p>
                        <Button variant="secondary" text="Попробовать ещё раз" onClick={this.load} />
                    </div>
                )}

                {state.status === 'too-long' && (
                    <p role="alert">
                        {maxQueryLength !== null && queryLength(query) > maxQueryLength
                            ? `Запрос слишком длинный — сократите его до ${maxQueryLength} символов.`
                            : 'Запрос слишком длинный — сократите его.'}
                    </p>
                )}

                {state.status === 'ready' && (
                    <>
                        {state.items.length > 0 && state.map ? (
                            <SearchMap items={state.items} total={state.total} />
                        ) : state.items.length > 0 ? (
                            <div class="search-page__grid">
                                {state.items.map(item => (
                                    <ProductCard
                                        key={item.id}
                                        {...item}
                                        href={`/listing/${item.id}`}
                                        source="search"
                                    />
                                ))}
                            </div>
                        ) : (
                            <>
                                <div class="search-page__empty">
                                    <span class="search-page__empty-icon" aria-hidden="true">
                                        <svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="2">
                                            <circle cx="19" cy="19" r="14" /><path d="m30 30 10 10" />
                                        </svg>
                                    </span>
                                    <strong class="search-page__empty-title">Мы не нашли то, что вы искали</strong>
                                    <p class="search-page__desktop">{getEmptyMessage(query, page, this.props.filters)}</p>
                                    <p class="search-page__empty-hint">Попробуйте изменить запрос или сбросить фильтры</p>
                                    {(query || page > 1 || Object.keys(this.props.filters).length > 0) && (
                                        <a class="search-page__action" data-link href="/search">Сбросить фильтры</a>
                                    )}
                                </div>
                                {state.suggestion && <section class="search-page__suggestions">
                                    <h2 class="search-page__suggestions-title">Возможно, вам понравится</h2>
                                    <ProductCard {...state.suggestion} href={`/listing/${state.suggestion.id}`} source="search" />
                                </section>}
                            </>
                        )}

                        {(page > 1 || page * pageSize < state.total) && (
                            <nav class="search-page__pages" aria-label="Страницы результатов">
                                {page > 1 && <a class="search-page__page-link" data-link href={this.pageUrl(page - 1)}>Назад</a>}
                                <span>Страница {page}</span>
                                {page * pageSize < state.total && (
                                    <a class="search-page__page-link" data-link href={this.pageUrl(page + 1)}>Далее</a>
                                )}
                            </nav>
                        )}
                    </>
                )}
            </section>
        );
    }
}
