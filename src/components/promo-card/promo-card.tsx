import type { Promo } from '@/lib/catalog';
import './promo-card.scss';

export const PromoCard = ({ title, subtitle, image }: Promo) => (
    <div class="promo-card">
        <div class="promo-card__text">
            <h3 class="promo-card__title">{title}</h3>
            <p class="promo-card__subtitle">{subtitle}</p>
        </div>
        <img src={image} alt="" loading="lazy" class="promo-card__img" />
    </div>
);
