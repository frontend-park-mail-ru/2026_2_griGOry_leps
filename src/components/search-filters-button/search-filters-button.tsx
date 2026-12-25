import { Component } from 'goget-vdom';
import { navigate } from 'goget-router';
import { FilterDrawer } from '@/pages/search-page/filter-drawer';
import { filteredSearchUrl } from '@/pages/search-page/filter-navigation';
import './search-filters-button.scss';

export class SearchFiltersButton extends Component<object, { open: boolean }> {
    state = { open: false };

    private close = () => this.setState({ open: false });

    render() {
        return (
            <div class="search-filters-button">
                <button
                    type="button"
                    class="search-filters-button__trigger"
                    aria-haspopup="dialog"
                    aria-expanded={String(this.state.open)}
                    onClick={() => this.setState({ open: true })}
                >
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        aria-hidden="true"
                    >
                        <path d="M2 7h20M2 17h20" />
                        <circle cx="8" cy="7" r="3" fill="currentColor" />
                        <circle cx="16" cy="17" r="3" fill="currentColor" />
                    </svg>
                    Фильтры
                </button>
                {this.state.open && (
                    <FilterDrawer
                        filters={{}}
                        onClose={this.close}
                        onApply={filters => {
                            this.close();
                            navigate(filteredSearchUrl(filters));
                        }}
                    />
                )}
            </div>
        );
    }
}
