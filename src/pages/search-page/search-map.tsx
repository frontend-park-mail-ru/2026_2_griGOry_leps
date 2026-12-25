import { Component } from 'goget-vdom';
import { assetUrl, type AdCard } from '@/lib/api';
import { formatPrice } from '@/lib/core';
import { searchResultsUrl } from './filter-navigation';
import './search-map.scss';

interface Results {
    items: AdCard[];
    total: number;
}

interface MapSnapshot extends Results {
    url: string;
    center: [number, number];
    zoom: number;
    selected?: number;
}

export function savedMap(): MapSnapshot | undefined {
    const saved = history.state?.searchMap;
    return saved?.url === searchResultsUrl() ? saved : undefined;
}

interface Group {
    position: [number, number];
    items: AdCard[];
}

export function groupPoints(items: AdCard[]) {
    const groups = new Map<string, Group>();
    for (const item of items) {
        const point = item.map_point;
        if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)
            || Math.abs(point.lat) > 90 || Math.abs(point.lon) > 180) continue;
        const key = `${point.lat},${point.lon}`;
        const group = groups.get(key);
        if (group) group.items.push(item);
        else groups.set(key, { position: [point.lat, point.lon], items: [item] });
    }
    return [...groups.values()];
}

interface MapState {
    selected?: AdCard;
    error?: boolean;
    tilesMissing?: boolean;
}

export class SearchMap extends Component<Results, MapState> {
    private groups = groupPoints(this.props.items);
    private url = searchResultsUrl();
    private container: HTMLElement | null = null;
    private map?: import('leaflet').Map;
    private markers = new Map<AdCard[], import('leaflet').Marker>();

    componentDidMount() {
        if (this.groups.length) void this.mountMap();
    }

    componentWillUnmount() {
        this.map?.remove();
    }

    private save = () => {
        if (!this.map || searchResultsUrl() !== this.url) return;
        const { lat, lng } = this.map.getCenter();
        const searchMap: MapSnapshot = {
            url: this.url, items: this.props.items, total: this.props.total,
            center: [lat, lng], zoom: this.map.getZoom(), selected: this.state.selected?.id,
        };
        history.replaceState({ ...history.state, searchMap }, '');
    };

    private select(selected?: AdCard, pan = true) {
        this.setState({ selected });
        for (const [items, marker] of this.markers) {
            const active = !!selected && items.includes(selected);
            marker.getElement()?.setAttribute('aria-pressed', String(active));
            marker.setZIndexOffset(active ? 1000 : 0);
            if (active && pan) this.map?.panInside(marker.getLatLng(), {
                paddingTopLeft: [28, 82], paddingBottomRight: [76, 196], animate: false,
            });
        }
        this.save();
    }

    private fit = () => {
        this.map?.fitBounds(this.groups.map(group => group.position), {
            padding: [76, 80], maxZoom: 14, animate: false,
        });
    };

    private async mountMap() {
        try {
            const [L] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
            if (!this.container) return;
            const map = this.map = L.map(this.container, { zoomControl: false, maxZoom: 19, minZoom: 1 });
            L.control.zoom({ position: 'topright', zoomInTitle: 'Приблизить', zoomOutTitle: 'Отдалить' }).addTo(map);
            const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            });
            let hasTiles = false;
            tiles.on('tileload', () => {
                hasTiles = true;
                if (this.state.tilesMissing) this.setState({ tilesMissing: false });
            });
            tiles.on('load', () => {
                if (!hasTiles) this.setState({ tilesMissing: true });
            });
            tiles.addTo(map);
            for (const { items, position } of this.groups) {
                const count = items.length;
                const title = count > 1 ? `Объявлений в точке: ${count}` : items[0].title;
                const icon = L.divIcon({
                    className: 'search-map__marker',
                    html: `<span class="search-map__pin">${count > 1 ? count : ''}</span>`,
                    iconSize: [44, 44], iconAnchor: [22, 38],
                });
                const marker = L.marker(position, { icon, title })
                    .on('click', () => this.select(items[0])).addTo(map);
                this.markers.set(items, marker);
            }
            const saved = savedMap();
            if (saved) map.setView(saved.center, saved.zoom);
            else this.fit();
            for (const marker of this.markers.values()) {
                marker.getElement()?.setAttribute('aria-label', marker.options.title!);
            }
            map.on('click', () => this.select());
            map.on('moveend', this.save);
            this.select(this.props.items.find(item => item.id === saved?.selected), false);
        } catch {
            this.setState({ error: true });
        }
    }

    private card(item: AdCard) {
        const { items } = this.groups.find(group => group.items.includes(item))!;
        const index = items.indexOf(item);
        const step = (delta: number) => this.select(items[(index + delta + items.length) % items.length]);
        const photo = assetUrl(item.image_url);
        return (
            <article key={item.id} class="search-map__card" data-ad-id={item.id} data-card-source="search" aria-live="polite">
                <button class="search-map__close" type="button" aria-label="Закрыть карточку" onClick={() => this.select()}>×</button>
                <a class="search-map__link" data-link href={`/listing/${item.id}`}>
                    {photo ? <img class="search-map__photo" src={photo} alt="" /> : <span class="search-map__photo">Нет фото</span>}
                    <span class="search-map__details">
                        <strong class="search-map__price">{item.is_free ? 'Даром' : `${formatPrice(item.price)} ₽`}</strong>
                        <span class="search-map__title">{item.title}</span>
                        {item.map_point?.source === 'city' && <span class="search-map__approx">Примерно, центр города</span>}
                    </span>
                </a>
                {items.length > 1 && (
                    <div class="search-map__pager">
                        <button type="button" class="search-map__step" aria-label="Предыдущее объявление" onClick={() => step(-1)}>‹</button>
                        <span>{index + 1} из {items.length}</span>
                        <button type="button" class="search-map__step" aria-label="Следующее объявление" onClick={() => step(1)}>›</button>
                    </div>
                )}
            </article>
        );
    }

    render() {
        if (!this.groups.length || this.state.error) {
            return <p class="search-map__empty" role="status">{this.state.error
                ? 'Не удалось загрузить карту. Переключитесь на список.'
                : 'У объявлений на этой странице нет координат. Посмотрите их в списке.'}</p>;
        }
        const count = this.groups.reduce((sum, group) => sum + group.items.length, 0);
        return (
            <div class="search-map">
                <div class="search-map__canvas" ref={el => { this.container = el; }} aria-label="Карта объявлений" />
                <div class="search-map__count" role="status">
                    {this.state.tilesMissing ? 'Не удалось загрузить фон карты' : `На карте ${count} из ${this.props.total}`}
                </div>
                <button type="button" class="search-map__fit" aria-label="Показать все метки" title="Показать все метки" onClick={this.fit}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                        <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" /><circle cx="12" cy="12" r="3" />
                    </svg>
                </button>
                {this.state.selected && this.card(this.state.selected)}
            </div>
        );
    }
}
