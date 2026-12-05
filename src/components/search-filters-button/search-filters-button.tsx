import { openFilters } from '@/pages/search-page/filter-navigation';
import './search-filters-button.scss';

export function SearchFiltersButton() {
    return (
        <div class="search-filters-button">
            <button
                type="button"
                class="search-filters-button__trigger"
                aria-haspopup="dialog"
                onClick={openFilters}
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
        </div>
    );
}
