import { Component } from 'goget-vdom';
import { ListingCard } from '@/components/listing-card/listing-card';
import type { Listing } from '@/lib/api';
import { pickupLocation } from '@/lib/listings';
import { createMap, loadLeaflet, markerIcon } from '@/lib/map';
import { listingPoint, type ListingPoint } from './point';
import './listing-location.scss';

export function ListingLocation({ listing }: { listing: Listing }) {
    const city = listing.city.trim();
    const address = pickupLocation({ city, address: listing.address?.trim() || null }) || city;
    const point = listingPoint(listing);
    if (!address && !point) return null;

    return (
        <ListingCard title="Местоположение" class="listing-location">
            {address && <p class="listing-location__address">{address}</p>}
            {point?.approximate && (
                <p class="listing-location__note">Примерное местоположение · центр города</p>
            )}
            {point && <LocationMap key={`${point.position}:${point.approximate}`} {...point} />}
        </ListingCard>
    );
}

class LocationMap extends Component<ListingPoint, { failed?: boolean }> {
    private container: HTMLElement | null = null;
    private observer?: IntersectionObserver;
    private map?: import('leaflet').Map;

    componentDidMount() {
        if (!this.container) return;
        if (typeof IntersectionObserver === 'undefined') {
            void this.mountMap();
            return;
        }
        this.observer = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.isIntersecting)) return;
            this.observer?.disconnect();
            void this.mountMap();
        }, { rootMargin: '250px' });
        this.observer.observe(this.container);
    }

    componentWillUnmount() {
        this.observer?.disconnect();
        this.container = null;
        this.map?.remove();
    }

    componentDidUpdate() {
        if (this.state.failed && this.map) {
            this.map.remove();
            this.map = undefined;
        }
    }

    private center = () => {
        this.map?.setView(this.props.position, this.props.approximate ? 12 : 16, { animate: false });
    };

    private async mountMap() {
        try {
            const L = await loadLeaflet();
            if (!this.container) return;
            const map = this.map = createMap(L, this.container, failed => this.setState({ failed }), {
                scrollWheelZoom: false,
            });
            this.center();
            L.marker(this.props.position, {
                icon: markerIcon(L, 'listing-location__marker'),
                interactive: false,
                keyboard: false,
            }).addTo(map);
        } catch {
            if (this.container) this.setState({ failed: true });
        }
    }

    render() {
        if (this.state.failed) return <p class="listing-location__note" role="status">Карта временно недоступна</p>;
        return (
            <div class="listing-location__map">
                <div class="listing-location__canvas geo-map" ref={el => { this.container = el; }}
                    role="region" aria-label={this.props.approximate ? 'Центр города на карте' : 'Место встречи на карте'} />
                <button type="button" class="listing-location__center" onClick={this.center}
                    aria-label="Вернуться к метке" title="Вернуться к метке">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        stroke-width="2" stroke-linecap="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" />
                        <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                    </svg>
                </button>
            </div>
        );
    }
}
