import type { Promo } from '@/lib/catalog';
import './promo-card.scss';

export const PromoCard = ({ title, subtitle, image, href, containImage }: Promo) => {
    const Tag = href ? 'a' : 'div';
    return (
        <Tag class="promo-card" href={href} data-link={href ? true : undefined}>
            <div class="promo-card__text">
                <h3 class="promo-card__title">{title}</h3>
                <p class="promo-card__subtitle">{subtitle}</p>
            </div>
            <img src={image} alt="" loading="lazy"
                class={containImage ? 'promo-card__img promo-card__img--contain' : 'promo-card__img'} />
        </Tag>
    );
};
