import { Button } from '@/components/button/button';
import { ListingCard } from '@/components/listing-card/listing-card';
import { PriceHistory, readHistory } from '@/components/price-history/price-history';
import type { Listing } from '@/lib/api';
import { STATUS_LABELS, priceText } from '@/lib/listings';
import { ListingPromotion } from './listing-promotion';
import './listing-price-card.scss';

export interface ListingPriceCardProps {
    listing: Listing;
    busy: boolean;
    cartError: string;
    onAddToCart: () => void;
    onBuyNow: () => void;
    onWriteSeller?: () => void;
    onClose: () => void;
    onDelete: () => void;
    onShare?: () => void;
    onRetryHistory: () => Promise<void>;
}

export const ListingPriceCard = ({
    listing, busy, cartError, onAddToCart, onBuyNow, onWriteSeller, onClose, onDelete, onShare, onRetryHistory,
}: ListingPriceCardProps) => {
    const negotiable = listing.is_negotiable && !listing.is_free;
    const points = readHistory(listing.price_history);
    const hasPrice = listing.is_free || listing.price !== null;
    const hasHistory = (points?.length ?? 0) > 0;
    const reduced = hasPrice && (points?.at(-1)?.delta ?? 0) < 0;
    const shareButton = onShare && (
        <button type="button" class="listing-price-card__share" onClick={onShare}>Поделиться объявлением</button>
    );

    return (
        <ListingCard class="listing-price-card">
            {listing.is_owner && (
                <span class={`listing-price-card__status listing-price-card__status--${listing.status}`}>
                    {STATUS_LABELS[listing.status]}
                </span>
            )}
            <span class="listing-price-card__price">{priceText(listing)}</span>
            {(hasPrice || hasHistory) && (
                <PriceHistory key={listing.id} listing={listing} points={points} onRetry={onRetryHistory} />
            )}
            {(negotiable || reduced || listing.has_delivery) && (
                <div class="listing-price-card__tags">
                    {negotiable && <span class="listing-price-card__tag">Торг уместен</span>}
                    {reduced && <span class="listing-price-card__tag listing-price-card__tag--reduced">Цена снижена</span>}
                    {listing.has_delivery && (
                        <span class="listing-price-card__tag listing-price-card__tag--delivery">Доставка</span>
                    )}
                </div>
            )}

            {listing.is_owner ? (
                <div class="listing-price-card__owner-actions">
                    {listing.status !== 'sold' && (
                        <a href={`/listing/${listing.id}/edit`} data-link class="listing-price-card__link">Редактировать</a>
                    )}
                    {listing.status === 'active' && (
                        <ListingPromotion key={listing.id} listing={listing} disabled={busy} />
                    )}
                    <div class="listing-price-card__actions">
                        {listing.status === 'active' && (
                            <Button text="Снять с продажи" variant="secondary" block disabled={busy} onClick={onClose} />
                        )}
                        <Button text="Удалить" variant="secondary" block disabled={busy} onClick={onDelete} />
                    </div>
                    {shareButton}
                </div>
            ) : listing.status === 'active' && (
                <div class="listing-price-card__actions">
                    <Button text="Купить сейчас" block disabled={busy} onClick={onBuyNow} />
                    {listing.in_cart
                        ? <a href="/cart" data-link class="listing-price-card__to-cart">✓ Перейти в корзину</a>
                        : (
                            <button type="button" class="listing-price-card__to-cart" disabled={busy} onClick={onAddToCart}>
                                Добавить в корзину
                            </button>
                        )}
                    {shareButton}
                    {cartError && <p class="listing-price-card__error" role="alert">{cartError}</p>}
                </div>
            )}
            {!listing.is_owner && listing.status === 'active' && onWriteSeller && (
                <Button text="Написать продавцу" variant="secondary" block onClick={onWriteSeller} />
            )}
        </ListingCard>
    );
};
