import { assetUrl, type ListingStatus, type MyAdCard as MyAd } from '@/lib/api';
import { formatDay, formatPrice } from '@/lib/core';
import { formatViews } from '@/lib/listings';
import './my-ad-card.scss';
import { Component, type Child } from 'goget-vdom';

export interface MyAdCardProps {
    ad: MyAd;
    onCloseListing: (ad: MyAd) => void;
    onDelete: (ad: MyAd) => void;
}

type StatusTone = 'success' | 'warning' | 'muted';

const STATUS: Record<ListingStatus, { label: string; tone: StatusTone }> = {
    active: { label: 'Активно', tone: 'success' },
    moderation: { label: 'На проверке', tone: 'warning' },
    rejected: { label: 'Не прошло проверку', tone: 'warning' },
    draft: { label: 'Черновик', tone: 'muted' },
    closed: { label: 'Снято', tone: 'muted' },
    sold: { label: 'Продано', tone: 'muted' },
};

const DIMMED: ListingStatus[] = ['draft', 'closed', 'sold'];

function getMeta(ad: MyAd): string {
    const date = formatDay(ad.updated_at || ad.created_at);
    const parts = [
        ad.city,
        ad.has_delivery ? 'есть доставка' : '',
        date ? `${ad.status === 'draft' ? 'сохранено' : 'обновлено'} ${date}` : '',
    ];
    return parts.filter(Boolean).join(' · ');
}

function getPrice(ad: MyAd): string {
    return ad.is_free ? 'Даром' : `${formatPrice(ad.price)} ₽`;
}

class AdActions extends Component<{ children?: Child }, { open: boolean }> {
    state = { open: false };

    render() {
        return <div class="my-ad-card__menu">
            <button type="button" class="my-ad-card__toggle" aria-label="Действия с объявлением"
                aria-expanded={String(this.state.open)} onClick={() => this.setState({ open: !this.state.open })}>⋯</button>
            <div class={this.state.open ? 'my-ad-card__actions my-ad-card__actions--open' : 'my-ad-card__actions'}
                onClick={() => this.setState({ open: false })}>{this.props.children}</div>
        </div>;
    }
}

export const MyAdCard = ({ ad, onCloseListing, onDelete }: MyAdCardProps) => {
    const { label, tone } = STATUS[ad.status];
    const dimmed = DIMMED.includes(ad.status);
    const canClose = ad.status === 'active' || ad.status === 'moderation';
    const imageUrl = assetUrl(ad.image_url);
    const editHref = `/listing/${ad.id}/edit`;

    return (
        <article class="my-ad-card" data-ad-id={ad.id}>
            <div class={dimmed ? 'my-ad-card__photo my-ad-card__photo--dimmed' : 'my-ad-card__photo'}>
                {imageUrl && <img class="my-ad-card__image" src={imageUrl} alt={ad.title} loading="lazy" />}
            </div>

            <div class="my-ad-card__info">
                <span class={`my-ad-card__status my-ad-card__status--${tone}`}>
                    <span class="my-ad-card__dot" aria-hidden="true" />
                    {label}
                </span>
                <h3 class="my-ad-card__title">{ad.title}</h3>
                <span class="my-ad-card__price">{getPrice(ad)}</span>
                {typeof ad.views_count === 'number' && (
                    <span class="my-ad-card__meta">{formatViews(ad.views_count)}</span>
                )}
                {ad.status === 'rejected' && ad.rejection_reason
                    ? <span class="my-ad-card__meta">Причина: {ad.rejection_reason}</span>
                    : <span class="my-ad-card__meta">{getMeta(ad)}</span>}
            </div>

            <AdActions>
                {ad.status === 'draft' && (
                    <a href={editHref} data-link class="my-ad-card__action my-ad-card__action--primary">Продолжить</a>
                )}
                {ad.status === 'rejected' && (
                    <a href={editHref} data-link class="my-ad-card__action">Исправить и отправить</a>
                )}
                {canClose && (
                    <>
                        <a href={editHref} data-link class="my-ad-card__action">Редактировать</a>
                        <button type="button" class="my-ad-card__action" onClick={() => onCloseListing(ad)}>Снять с продажи</button>
                    </>
                )}
                <button type="button" class="my-ad-card__delete" onClick={() => onDelete(ad)}>Удалить</button>
            </AdActions>
        </article>
    );
};
