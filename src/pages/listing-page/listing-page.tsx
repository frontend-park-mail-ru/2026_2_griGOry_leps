import { Component } from 'goget-vdom';
import './listing-page.scss';
import { FavoriteButton } from '@/components/favorite-button/favorite-button';

import { Breadcrumbs } from '@/components/breadcrumbs/breadcrumbs';
import { ConfirmModal } from '@/components/confirm-modal/confirm-modal';
import { Skeleton } from '@/components/skeleton/skeleton';
import { CloseListingModal } from '@/components/close-listing-modal/close-listing-modal';
import { DeleteBlockedModal } from '@/components/delete-blocked-modal/delete-blocked-modal';
import { DeleteListingModal } from '@/components/delete-listing-modal/delete-listing-modal';
import { ListingCard } from '@/components/listing-card/listing-card';
import { ListingGallery } from '@/components/listing-gallery/listing-gallery';
import { ListingViewsCard } from '@/components/listing-views/listing-views';
import { ListingPriceCard } from '@/components/listing-price-card/listing-price-card';
import { QrShareModal, ShareIcon } from '@/components/qr-share/qr-share';
import { ListingSellerCard } from '@/components/listing-seller-card/listing-seller-card';
import { ProductCard } from '@/components/product-card/product-card';
import {
    ApiError, addToCart, closeListing, deleteListing, getListing,
    type AdCard, type CloseReason, type Listing, type User,
} from '@/lib/api';
import { formatDay, logWarn, showToast } from '@/lib/core';
import {
    CONDITION_LABELS, UNPAID_ORDER_TEXT, formatViews, hasUnpaidOrder, pickupLocation,
    invalidateHomeFeed, isPublicListing, statusNotice,
} from '@/lib/listings';
import { setCartCount } from '@/lib/cart';
import { canGoBack, goToLogin, navigate } from 'goget-router';

export interface ListingPageProps {
    listing: Listing;
    similar: AdCard[];
    user: User | null;
}

type Dialog = 'confirm-close' | 'close' | 'delete' | 'blocked' | 'chat-login' | 'share' | null;

const sellerChat = (id: number) => `/profile/messages/listing/${id}`;

function backToPreviousPage(event: MouseEvent) {
    if (!canGoBack() || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.back();
}

export const ListingLoading = () => (
    <div class="listing-page listing-page--loading" role="status" aria-label="Загрузка объявления">
        <a href="/" data-link aria-label="Назад" onClick={backToPreviousPage}>←</a>
        <Skeleton width="100%" height="min(85vw, 360px)" radius={12} />
        <Skeleton width="34%" height={24} />
        <Skeleton width="75%" height={16} />
        <Skeleton width="60%" height={16} />
    </div>
);

export interface ListingPageState {
    listing: Listing;
    dialog: Dialog;
    dialogError: string;
    busy: boolean;
    cartError: string;
}

function actionError(err: unknown, fallback: string): string {
    if (!(err instanceof ApiError)) return fallback;
    if (err.network) return 'Нет соединения с сервером. Проверьте интернет';
    if (err.timeout) return 'Сервер не отвечает. Попробуйте ещё раз';
    if (hasUnpaidOrder(err)) return UNPAID_ORDER_TEXT;
    if (err.status === 409) return 'Объявление уже не активно. Обновите страницу';
    if (err.status === 404) return 'Объявление уже удалено';
    if (err.status === 401) return 'Сессия истекла. Войдите заново';
    return fallback;
}

function listingSpecs(listing: Listing) {
    const location = pickupLocation(listing);
    return [
        ...(listing.condition ? [{ key: 'condition', name: 'Состояние', value: CONDITION_LABELS[listing.condition] }] : []),
        ...listing.attributes,
        ...(location ? [{ key: 'address', name: 'Где забрать', value: location }] : []),
    ];
}

function cartErrorText(err: unknown): string {
    if (err instanceof ApiError && (err.network || err.timeout)) return 'Нет интернета, попробуйте позже';
    if (err instanceof ApiError && err.status === 409) return 'Товар уже недоступен';
    return 'Не удалось добавить в корзину. Попробуйте ещё раз';
}

export class ListingPage extends Component<ListingPageProps, ListingPageState> {
    statsTimer?: number;
    refreshingStats = false;

    constructor(props: ListingPageProps) {
        super(props);
        this.state = {
            listing: props.listing,
            dialog: null,
            dialogError: '',
            busy: false,
            cartError: '',
        };
    }

    componentDidMount() {
        if (!this.props.listing.is_owner) return;
        this.statsTimer = window.setInterval(this.refreshStats, 30_000);
        document.addEventListener('visibilitychange', this.refreshStats);
        window.addEventListener('focus', this.refreshStats);
    }

    componentWillUnmount() {
        window.clearInterval(this.statsTimer);
        this.statsTimer = undefined;
        document.removeEventListener('visibilitychange', this.refreshStats);
        window.removeEventListener('focus', this.refreshStats);
    }

    retryHistory = async () => {
        const { id } = this.state.listing;
        const { price, price_history, is_free, is_negotiable } = await getListing(id);
        if (this.state.listing.id === id && Array.isArray(price_history)) {
            this.setState(({ listing }) => ({
                listing: { ...listing, price, price_history, is_free, is_negotiable },
            }));
        }
    };

    refreshStats = async () => {
        if (document.hidden || this.refreshingStats) return;
        this.refreshingStats = true;
        try {
            const { activity, views_count, views_by_day, is_owner, promoted_until } = await getListing(this.props.listing.id);
            if (this.statsTimer !== undefined && is_owner) {
                if (promoted_until !== this.state.listing.promoted_until) invalidateHomeFeed();
                this.setState(({ listing }) => ({
                    listing: { ...listing, activity, views_count, views_by_day, promoted_until },
                }));
            }
        } catch (err) {
            logWarn('Не удалось обновить статистику объявления:', err);
        } finally {
            this.refreshingStats = false;
        }
    };

    openDialog = (dialog: Dialog) => {
        this.setState({ dialog, dialogError: '' });
    };

    closeDialog = () => {
        if (this.state.busy && this.state.dialog !== 'share') return;
        this.setState({ dialog: null, dialogError: '' });
    };

    handleClose = async (reason: CloseReason) => {
        this.setState({ busy: true, dialogError: '' });
        try {
            const updated = await closeListing(this.state.listing.id, reason);
            this.setState({ listing: updated, dialog: null });
            showToast('Объявление снято с продажи');
        } catch (err) {
            logWarn('Не удалось снять объявление:', err);
            this.setState({ dialogError: actionError(err, 'Не удалось снять объявление. Попробуйте ещё раз') });
        } finally {
            this.setState({ busy: false });
        }
    };

    handleDelete = async () => {
        this.setState({ busy: true, dialogError: '' });
        try {
            await deleteListing(this.state.listing.id);
            showToast('Объявление удалено');
            navigate('/profile/listings');
        } catch (err) {
            logWarn('Не удалось удалить объявление:', err);
            if (hasUnpaidOrder(err)) {
                this.setState({ busy: false, dialog: 'blocked' });
                return;
            }
            this.setState({ busy: false, dialogError: actionError(err, 'Не удалось удалить объявление. Попробуйте ещё раз') });
        }
    };

    handleAddToCart = async () => {
        if (!this.props.user) {
            goToLogin();
            return;
        }

        this.setState({ busy: true, cartError: '' });
        try {
            const { items_count: count } = await addToCart(this.state.listing.id);
            setCartCount(count);
            this.setState({ listing: { ...this.state.listing, in_cart: true } });
            showToast('Товар добавлен в корзину');
        } catch (err) {
            logWarn('Не удалось добавить в корзину:', err);
            this.setState({ cartError: cartErrorText(err) });
        } finally {
            this.setState({ busy: false });
        }
    };

    handleBuyNow = async () => {
        if (!this.props.user) {
            goToLogin();
            return;
        }

        const { listing } = this.state;
        this.setState({ busy: true, cartError: '' });
        try {
            if (!listing.in_cart) setCartCount((await addToCart(listing.id)).items_count);
            navigate(`/checkout?ids=${listing.id}`);
        } catch (err) {
            logWarn('Не удалось перейти к оформлению:', err);
            this.setState({ busy: false, cartError: cartErrorText(err) });
        }
    };

    handleWriteSeller = () => {
        if (this.props.user) navigate(sellerChat(this.state.listing.id));
        else this.openDialog('chat-login');
    };

    renderDialog() {
        const { listing, dialog, dialogError, busy } = this.state;

        switch (dialog) {
            case 'chat-login':
                return <ConfirmModal title="Войдите, чтобы написать продавцу"
                    description="После входа откроется диалог по этому объявлению."
                    confirmLabel="Войти" pending={false} error=""
                    onConfirm={() => navigate(`/login?next=${encodeURIComponent(sellerChat(listing.id))}`)}
                    onClose={this.closeDialog} />;
            case 'confirm-close':
                return <ConfirmModal title="Снять с продажи?" description="Объявление пропадёт из поиска."
                    confirmLabel="Подтвердить" pending={busy} error="" onConfirm={() => this.openDialog('close')} onClose={this.closeDialog} />;
            case 'close':
                return <CloseListingModal pending={busy} error={dialogError} onConfirm={this.handleClose} onClose={this.closeDialog} />;
            case 'delete':
                return (
                    <DeleteListingModal
                        title={listing.title}
                        pending={busy}
                        error={dialogError}
                        onConfirm={this.handleDelete}
                        onClose={this.closeDialog}
                    />
                );
            case 'blocked':
                return <DeleteBlockedModal onClose={this.closeDialog} />;
            case 'share':
                return (
                    <QrShareModal
                        kind="listing"
                        url={new URL(`/listing/${listing.id}`, window.location.origin).href}
                        name={listing.title || 'Без названия'}
                        onClose={this.closeDialog}
                    />
                );
            default:
                return null;
        }
    }

    render() {
        const { listing, busy, cartError } = this.state;
        const { similar } = this.props;
        const title = listing.title || 'Без названия';
        const notice = statusNotice(listing);
        const specs = listingSpecs(listing);
        const viewsCount = listing.views_count;
        const shareable = isPublicListing(listing);

        return (
            <div class="listing-page">
                <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: title }]} />
                <header class="listing-page__mobile-head">
                    <a class="listing-page__back" href={listing.is_owner ? '/profile/listings' : '/'} data-link aria-label="Назад" onClick={backToPreviousPage}>←</a>
                    <div class="listing-page__head-actions">
                        {shareable && (
                            <button class="listing-page__share" type="button" aria-label="Поделиться объявлением" onClick={() => this.openDialog('share')}>
                                <ShareIcon />
                            </button>
                        )}
                        <details class="listing-page__menu">
                            <summary class="listing-page__more" aria-label="Действия с объявлением">⋯</summary>
                            <div class="listing-page__options" onClick={(event: MouseEvent) => {
                                (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open');
                            }}>
                                {listing.is_owner ? <>
                                    {listing.status === 'active' && <button class="listing-page__option" type="button" onClick={() => this.openDialog('confirm-close')}>Снять с продажи</button>}
                                    <button class="listing-page__option" type="button" onClick={() => this.openDialog('delete')}>Удалить объявление</button>
                                </> : <>
                                    <a class="listing-page__option" href={`/seller/${listing.seller.id}`} data-link>Профиль продавца</a>
                                </>}
                            </div>
                        </details>
                    </div>
                </header>

                {notice && (
                    <p class={`listing-page__notice listing-page__notice--${listing.status}`} role="status">{notice}</p>
                )}

                <h1 class="listing-page__title">{title}</h1>

                <div class="listing-page__layout">
                    <div class="listing-page__main">
                        <ListingGallery photos={listing.photos} title={title} />
                        <h1 class="listing-page__mobile-title">{title}</h1>

                        {listing.description && (
                            <ListingCard title="Описание">
                                <p class="listing-page__description">{listing.description}</p>
                            </ListingCard>
                        )}

                        {specs.length > 0 && (
                            <ListingCard title="Характеристики" class="listing-page__specs">
                                <dl class="listing-specs">
                                    {specs.map((spec) => (
                                        <div key={spec.key} class="listing-specs__row">
                                            <dt class="listing-specs__name">{spec.name}</dt>
                                            <dd class="listing-specs__value">{spec.value}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </ListingCard>
                        )}

                        {listing.published_at && (
                            <p class="listing-page__meta">Размещено {formatDay(listing.published_at)}</p>
                        )}
                        {!listing.is_owner && typeof viewsCount === 'number' && (
                            <p class="listing-page__meta">{formatViews(viewsCount)}</p>
                        )}
                    </div>

                    <aside class="listing-page__aside">
                        <ListingPriceCard
                            listing={listing}
                            onRetryHistory={this.retryHistory}
                            busy={busy}
                            cartError={cartError}
                            onAddToCart={this.handleAddToCart}
                            onBuyNow={this.handleBuyNow}
                            onWriteSeller={this.handleWriteSeller}
                            onClose={() => this.openDialog('close')}
                            onDelete={() => this.openDialog('delete')}
                            onShare={shareable ? () => this.openDialog('share') : undefined}
                        />
                        {['active', 'sold', 'closed'].includes(listing.status) && (
                            <FavoriteButton
                                active={listing.status === 'active'}
                                card={{
                                    id: listing.id,
                                    title,
                                    price: listing.price ?? '0',
                                    is_free: listing.is_free,
                                    image_url: listing.photos.find(photo => photo.is_main)?.thumb_url
                                        ?? listing.photos[0]?.thumb_url
                                        ?? null,
                                    city: listing.city,
                                    has_delivery: listing.has_delivery,
                                    created_at: listing.created_at,
                                }}
                            />
                        )}
                        
                        {listing.is_owner && typeof viewsCount === 'number' && (
                            <div id="listing-statistics" class="listing-page__statistics"><ListingViewsCard
                                activity={listing.activity}
                                startedAt={listing.published_at ?? listing.created_at}
                                total={viewsCount}
                                days={listing.views_by_day}
                            /></div>
                        )}
                        {!listing.is_owner && <ListingSellerCard seller={listing.seller} />}
                        {!listing.is_owner && (
                            <ListingCard title="Безопасная сделка" accent>
                                <p class="listing-page__safe-text">
                                    Оплачивайте через GoGET: деньги получит продавец только после того, как вы заберёте товар.
                                </p>
                            </ListingCard>
                        )}
                    </aside>
                </div>

                {similar.length > 0 && (
                    <section class="listing-page__similar">
                        <h2 class="listing-page__similar-title">Похожие объявления</h2>
                        <div class="listing-page__similar-grid">
                            {similar.map((item) => (
                                <ProductCard key={item.id} {...item} href={`/listing/${item.id}`} source="listing" />
                            ))}
                        </div>
                    </section>
                )}

                {this.renderDialog()}
                <div class="listing-page__bar">
                    {listing.is_owner ? <>
                        {listing.status !== 'sold' && <a href={`/listing/${listing.id}/edit`} data-link class="listing-page__action">Редактировать</a>}
                        {listing.status === 'sold' && <a href="/profile/listings" data-link class="listing-page__action">Мои объявления</a>}
                    </> : <>
                        {listing.in_cart && listing.status === 'active'
                            ? <a href="/cart" data-link class="listing-page__action">Перейти в корзину</a>
                            : <button type="button" class="listing-page__action" disabled={busy || listing.status !== 'active'} onClick={this.handleAddToCart}>В корзину</button>}
                        <button type="button" class="listing-page__action listing-page__buy-action" disabled={busy || listing.status !== 'active'} onClick={this.handleBuyNow}>Купить сейчас</button>
                        {cartError && <p class="listing-page__bar-error" role="alert">{cartError}</p>}
                    </>}
                </div>
            </div>
        );
    }
}
