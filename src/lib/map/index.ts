import './map.scss';

type Leaflet = typeof import('leaflet');

export function validPoint(point: { lat: number; lon: number }) {
    return Number.isFinite(point.lat) && Number.isFinite(point.lon)
        && Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180;
}

export async function loadLeaflet() {
    const [leaflet] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
    return leaflet;
}

export function createMap(L: Leaflet, container: HTMLElement, onTilesMissing: (missing: boolean) => void,
    options: import('leaflet').MapOptions = {}) {
    const map = L.map(container, { zoomControl: false, maxZoom: 19, minZoom: 1, ...options });
    map.attributionControl.setPrefix('Leaflet');
    L.control.zoom({ position: 'topright', zoomInTitle: 'Приблизить', zoomOutTitle: 'Отдалить' }).addTo(map);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
    let loaded = false;
    let missing = false;
    tiles.on('tileload', () => {
        loaded = true;
        if (missing) {
            missing = false;
            onTilesMissing(false);
        }
    });
    tiles.on('load', () => {
        if (!loaded && !missing) {
            missing = true;
            onTilesMissing(true);
        }
    });
    tiles.addTo(map);
    return map;
}

export function markerIcon(L: Leaflet, className: string, count = 1) {
    return L.divIcon({
        className,
        html: `<span class="geo-map__pin">${count > 1 ? count : ''}</span>`,
        iconSize: [44, 44], iconAnchor: [22, 38],
    });
}
