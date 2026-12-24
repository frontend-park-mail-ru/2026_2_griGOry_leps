import { navigate, redirect } from 'goget-router';

export function filtersAreOpen() {
    return location.pathname === '/search'
        && new URLSearchParams(location.search).get('filters') === 'open';
}

export function openFilters() {
    const params = new URLSearchParams(
        location.pathname === '/search' ? location.search : '',
    );
    params.set('filters', 'open');

    navigate(`/search?${params}`, {
        filterOrigin: location.pathname + location.search + location.hash,
    });
}

export function searchResultsUrl() {
    const params = new URLSearchParams(location.search);
    params.delete('filters');
    return params.size ? `${location.pathname}?${params}` : location.pathname;
}

export function closeFilters() {
    if (history.state?.filterOrigin) {
        history.back();
        return;
    }

    redirect(searchResultsUrl());
}

export function isMapView() {
    return new URLSearchParams(location.search).get('view') === 'map';
}
