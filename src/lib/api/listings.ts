import { logWarn } from '@/lib/core';
import { ensureOk, json } from './errors';
import { request } from './request';
import { fileBody, jsonBody, query } from './utils';
import type { AdCard, AdPage, CloseReason, Condition, ListingStatus, Price, SellerShort, Sort } from './types';

export interface UploadedPhoto {
    id: number;
    url: string;
    thumb_url: string;
}

export interface ListingPhoto extends UploadedPhoto {
    is_main: boolean;
}

export interface ListingPricePoint {
    price: Price;
    changed_at: string;
}

/** Объявление целиком (страница объявления) */
export interface Listing {
    promoted_until?: string;
    activity?: { favorites: number; contacts: number; carts: number };
    views_count?: number;
    views_by_day?: { date: string; count: number }[];
    id: number;
    title: string;
    category: { id: number; name: string; path: string } | null;
    description: string;
    photos: ListingPhoto[];
    price: Price | null;
    price_history?: ListingPricePoint[];
    is_free: boolean;
    is_negotiable: boolean;
    condition: Condition | null;
    city: string;
    address: string | null;
    location?: { lat: number; lon: number } | null;
    has_delivery: boolean;
    attributes: { key: string; name: string; value: string }[];
    status: ListingStatus;
    rejection_reason?: string | null;
    close_reason: CloseReason | null;
    seller: SellerShort;
    is_owner: boolean;
    in_cart: boolean;
    published_at: string | null;
    created_at: string;
    updated_at: string;
}
export interface ListingData {
    category_id?: number;
    title?: string;
    photo_ids?: number[];
    description?: string;
    price?: string;
    is_free?: boolean;
    is_negotiable?: boolean;
    condition?: Condition;
    address?: string;
    has_delivery?: boolean;
}

export interface CreateListingData extends ListingData {
    publish?: boolean;
}

export interface UpdateListingData extends Omit<ListingData, 'category_id' | 'price' | 'condition' | 'address'> {
    category_id?: number | null;
    price?: string | null;
    condition?: Condition | null;
    address?: string | null;
    publish?: boolean;
}

export interface ListingsQuery {
    q?: string;
    category_id?: number;
    city?: string;
    price_min?: string;
    price_max?: string;
    has_delivery?: boolean;
    sort?: Sort;
    limit?: number;
    offset?: number;
    cursor?: string;
}

export async function getListings(params: ListingsQuery = {}): Promise<AdPage> {
    return json(await request(`/listings${query(params)}`));
}

/** Лента для главной. При ошибке пустой список, чтобы главная не падала */
export async function getProducts(): Promise<AdCard[]> {
    try {
        return (await getListings()).items ?? [];
    } catch (err) {
        logWarn('API недоступен:', err);
        return [];
    }
}

export async function getListing(id: number, recordView = false): Promise<Listing> {
    return json(await request(`/listings/${id}${recordView ? '?view=true' : ''}`));
}

export interface PromotionPayment {
    payment_id: number;
    listing_id: number;
    price_kopecks: number;
    duration_hours: number;
    paid_at: string | null;
    expires_at: string | null;
}

export interface PromotionPlan {
    days: number;
    price_kopecks: number;
}

export async function getPromotionPlans(): Promise<PromotionPlan[]> {
    return json(await request('/listings/promotion/plans'));
}

export async function startPromotionPayment(id: number, days: number): Promise<PromotionPayment> {
    return json(await request(`/listings/${id}/promotion/payments${query({ days })}`, { method: 'POST' }));
}

export async function confirmPromotionPayment(id: number, paymentId: number): Promise<PromotionPayment> {
    return json(await request(`/listings/${id}/promotion/payments/${paymentId}/confirm`, { method: 'POST' }));
}

export type SearchFilters = Pick<
    ListingsQuery,
    'category_id' | 'city' | 'price_min' | 'price_max' | 'has_delivery' | 'sort'
> & {
    category_ids?: number[];
};

interface SearchParams {
    q: string;
    limit?: number;
    offset?: number;
    filters?: SearchFilters;
}

export async function searchListings({
    q,
    limit = 24,
    offset = 0,
    filters = {},
}: SearchParams): Promise<AdPage> {
    return json(await request(`/search${query({ q, limit, offset, ...filters })}`));
}

export async function createListing(data: CreateListingData): Promise<Listing> {
    return json(await request('/listings', { method: 'POST', ...jsonBody(data) }));
}

export async function updateListing(id: number, data: UpdateListingData): Promise<Listing> {
    return json(await request(`/listings/${id}`, { method: 'PATCH', ...jsonBody(data) }));
}

export async function deleteListing(id: number): Promise<void> {
    await ensureOk(await request(`/listings/${id}`, { method: 'DELETE' }));
}

export async function closeListing(id: number, reason: CloseReason): Promise<Listing> {
    return json(await request(`/listings/${id}/close`, { method: 'POST', ...jsonBody({ reason }) }));
}

export async function uploadListingPhoto(file: Blob): Promise<UploadedPhoto> {
    return json(await request('/listing-photos', { method: 'POST', ...fileBody(file) }));
}
