import { FavoriteButton } from '@/components/favorite-button/favorite-button';
import { assetUrl, type AdCard, type CardSource } from '@/lib/api';
import { formatPosted, formatPrice, formatRating } from '@/lib/core';
import './product-card.scss';

const StarIcon = () => (
    <svg class="product-card__star" viewBox="0 0 14 14" width="14" height="14" fill="currentColor" aria-hidden="true">
        <path d="M7 1.46 8.69 5.02l3.85.46-2.86 2.63.76 3.85L7 10.03l-3.44 1.93.76-3.85L1.46 5.48l3.85-.46L7 1.46Z" />
    </svg>
);

export interface ProductCardProps extends AdCard {
    href?: string;
    rating?: number;
    availabilityLabel?: string;
    source?: CardSource;
}

export const ProductCard = (props: ProductCardProps) => {
    const {
        id, title, price, is_free: isFree, image_url: imageUrl, has_delivery: hasDelivery, city, created_at: createdAt,
        href, rating, source,
    } = props;
    const src = assetUrl(imageUrl);
    const meta = [city, createdAt ? formatPosted(createdAt) : ''].filter(Boolean).join(' · ');

    return (
        <article class="product-card" data-ad-id={id} data-card-source={source}>
            <div class="product-card__img">
                {src && <img class="product-card__photo" src={src} alt={title} loading="lazy" />}
                {props.promoted && <span class="product-card__promotion">Продвигается</span>}
                {href && <FavoriteButton card={props} compact />}
            </div>
            <div class="product-card__body">
                <div class="product-card__price-row">
                    <span class="product-card__price">{props.availabilityLabel ?? (isFree ? 'Даром' : `${formatPrice(price).replaceAll('\u00a0', ' ')}\u00a0₽`)}</span>
                    {hasDelivery && (
                        <span class="product-card__delivery">
                            <img src="/img/truck.svg" alt="" aria-hidden="true" />
                            Доставка
                        </span>
                    )}
                </div>
                <h3 class="product-card__title">
                    {href ? <a href={href} data-link class="product-card__link">{title}</a> : title}
                </h3>
                {meta && <p class="product-card__meta">{meta}</p>}
                {rating !== undefined && (
                    <span class="product-card__rating" aria-label={`Рейтинг продавца ${formatRating(rating)}`}>
                        <StarIcon />
                        {formatRating(rating)}
                    </span>
                )}
            </div>
        </article>
    );
};
