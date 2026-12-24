import { Component } from 'goget-vdom';
import { navigate, redirect } from 'goget-router';
import { closeFilters, filtersAreOpen, openFilters, isMapView } from './filter-navigation';
import '@/components/chip-group/chip-group.scss';
import { getCategoryTree, type CategoryNode, type SearchFilters} from '@/lib/api';
import { formatPrice } from '@/lib/core';
import { FilterDrawer } from './filter-drawer';

interface FilterFormProps {
    query: string;
    filters: SearchFilters;
}

interface ToolbarState {
    categories: CategoryNode[];
    status: 'loading' | 'ready' | 'error';
    expanded: boolean;
}

interface ActiveFilter {
    label: string;
    keys: (keyof SearchFilters)[];
}

function activeFilters(filters: SearchFilters): ActiveFilter[] {
    const chips: ActiveFilter[] = [];
    const { city, price_min: min, price_max: max } = filters;

    if (city) chips.push({ label: city, keys: ['city'] });

    if (min || max) {
        const range = [min && `от ${formatPrice(min)}`, max && `до ${formatPrice(max)}`]
            .filter(Boolean)
            .join(' ');

        chips.push({ label: `Цена: ${range} ₽`, keys: ['price_min', 'price_max'] });
    }

    return chips;
}

export class SearchFilterForm extends Component<FilterFormProps, ToolbarState> {
    state: ToolbarState = {
        categories: [],
        status: 'loading',
        expanded: false,
    };

    componentDidMount() {
        void this.loadCategories();
    }

    loadCategories = async () => {
        this.setState({ status: 'loading' });
        try {
            this.setState({ categories: await getCategoryTree(), status: 'ready' });
        } catch {
            this.setState({ status: 'error' });
        }
    };

    apply = (filters: SearchFilters) => {
        const params = new URLSearchParams();

        if (this.props.query) params.set('q', this.props.query);
        for (const [name, value] of Object.entries(filters)) {
            if (value !== undefined && value !== '') params.set(name, String(value));
        }

        if (isMapView()) params.set('view', 'map');
        const url = params.size ? `/search?${params}` : '/search';

        if (filtersAreOpen()) {
            if (url === history.state?.filterOrigin) {
                closeFilters();
            } else {
                redirect(url);
            }
        } else if (url !== location.pathname + location.search) {
            navigate(url);
        }
    };

    render() {
        const { categories, status } = this.state;
        const { filters } = this.props;
        const chips = activeFilters(filters);
        const count = chips.length
            + Number(Boolean(filters.category_ids?.length) || filters.category_id !== undefined)
            + Number(filters.has_delivery !== undefined);

        return (
            <div class={this.state.expanded ? 'search-filters search-filters--expanded' : 'search-filters'}>
                <button type="button" class="search-filters__toggle" aria-label="Фильтры и сортировка"
                    aria-expanded={String(this.state.expanded)} onClick={() => this.setState({ expanded: !this.state.expanded })}>⋯</button>

                <div class="search-filters__active">
                    <span>Фильтры:</span>
                    <button
                        class="chip-group__chip"
                        type="button"
                        aria-haspopup="dialog"
                        onClick={openFilters}
                    >
                        {count ? `Все фильтры · ${count}` : 'Все фильтры'}
                    </button>

                    {chips.map(chip => (
                        <button
                            key={chip.keys[0]}
                            type="button"
                            class="chip-group__chip"
                            aria-label={`Убрать: ${chip.label}`}
                            onClick={() => {
                                const next = { ...filters };
                                for (const key of chip.keys) delete next[key];
                                this.apply(next);
                            }}
                        >
                            {chip.label} <span aria-hidden="true">×</span>
                        </button>
                    ))}

                    {count > 0 && (
                        <button
                            class="search-filters__reset"
                            type="button"
                            onClick={() => this.apply({ sort: filters.sort })}
                        >Сбросить всё</button>
                    )}
                </div>

                {filtersAreOpen() && (
                    <FilterDrawer
                        filters={filters}
                        categories={categories}
                        status={status}
                        onRetry={this.loadCategories}
                        onApply={this.apply}
                        onClose={closeFilters}
                    />
                )}
            </div>
        );
    }
}
