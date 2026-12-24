import type { Listing } from '@/lib/api';
import { validPoint } from '@/lib/map';

const cityCenters = new Map<string, [number, number]>([
    ['москва', [55.7558, 37.6173]],
    ['санкт-петербург', [59.9386, 30.3141]],
    ['балашиха', [55.7963, 37.9382]],
    ['химки', [55.8888, 37.4303]],
    ['мытищи', [55.9105, 37.7363]],
    ['подольск', [55.4312, 37.5457]],
    ['королев', [55.9163, 37.8545]],
    ['люберцы', [55.6765, 37.8933]],
    ['красногорск', [55.8311, 37.3302]],
    ['одинцово', [55.678, 37.263]],
    ['казань', [55.7961, 49.1064]],
    ['нижний новгород', [56.3269, 44.0059]],
    ['екатеринбург', [56.8389, 60.6057]],
    ['новосибирск', [55.0302, 82.9204]],
]);

export interface ListingPoint {
    position: [number, number];
    approximate: boolean;
}

export function listingPoint({ location, city }: Pick<Listing, 'location' | 'city'>): ListingPoint | undefined {
    if (location && validPoint(location)) {
        return { position: [location.lat, location.lon], approximate: false };
    }
    const key = city.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
    const position = cityCenters.get(key);
    if (position) return { position, approximate: true };
}
