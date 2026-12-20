import { Component } from 'goget-vdom';
import { Button } from '@/components/button/button';
import { Modal } from '@/components/modal/modal';
import {
    ApiError, confirmPromotionPayment, getPromotionPlans, startPromotionPayment,
    type Listing, type PromotionPayment, type PromotionPlan,
} from '@/lib/api';
import { plural } from '@/lib/core';
import { invalidateHomeFeed } from '@/lib/listings';

interface Props {
    listing: Listing;
    disabled: boolean;
}

interface State {
    payment: PromotionPayment | null;
    plans: PromotionPlan[];
    days: number;
    pending: boolean;
    error: string;
    card: '4242' | '0002';
    expiresAt?: string;
    success?: boolean;
}

function duration(days: number) {
    return `${days} ${plural(days, ['день', 'дня', 'дней'])}`;
}

function priceText(plan: PromotionPlan) {
    return `${(plan.price_kopecks / 100).toLocaleString('ru-RU')} ₽`;
}

function endDate(days: number) {
    const end = new Date(Date.now() + days * 86400000);
    return end.toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

export class ListingPromotion extends Component<Props, State> {
    state: State = { payment: null, card: '4242', plans: [], days: 7, pending: false, error: '' };

    start = async () => {
        if (this.state.pending) return;
        this.setState({ pending: true, error: '' });
        try {
            const plans = await getPromotionPlans();
            if (!plans.length) throw new Error('Empty promotion plans');
            this.setState({ plans, days: plans.find(plan => plan.days === 7)?.days ?? plans[0].days });
        } catch {
            this.setState({ error: 'Не удалось загрузить тарифы. Попробуйте ещё раз.' });
        } finally {
            this.setState({ pending: false });
        }
    };

    checkout = async () => {
        const plan = this.state.plans.find(item => item.days === this.state.days);
        if (!plan || this.state.pending) return;
        this.setState({ pending: true, error: '' });
        try {
            const payment = await startPromotionPayment(this.props.listing.id, plan.days);
            if (payment.duration_hours !== plan.days * 24 || payment.price_kopecks !== plan.price_kopecks) {
                this.setState({ error: 'Условия изменились. Закройте окно и откройте тарифы заново.' });
                return;
            }
            this.setState({ payment, card: '4242' });
        } catch (err) {
            this.setState({ error: err instanceof ApiError && err.status === 409
                ? 'Объявление уже продвигается или снято с продажи. Обновите страницу.'
                : 'Не удалось загрузить условия продвижения. Попробуйте ещё раз.' });
        } finally {
            this.setState({ pending: false });
        }
    };

    pay = async () => {
        const { payment, pending } = this.state;
        if (!payment || pending) return;
        this.setState({ pending: true, error: '' });
        try {
            if (this.state.card === '0002') {
                // A declined test card must never reach the confirmation endpoint.
                await new Promise(resolve => setTimeout(resolve, 600));
                this.setState({ error: 'Деньги не списаны, продвижение не подключено. Выберите другую карту и повторите оплату.' });
                return;
            }
            const result = await confirmPromotionPayment(this.props.listing.id, payment.payment_id);
            if (!result.paid_at || !result.expires_at || !(Date.parse(result.expires_at) > Date.now())) {
                throw new Error('Invalid promotion confirmation');
            }
            invalidateHomeFeed();
            this.setState({ expiresAt: result.expires_at, success: true, payment: null, plans: [] });
        } catch (err) {
            if (err instanceof ApiError && (err.status === 404 || err.status === 409)) {
                this.setState({ payment: null, error: 'Платёж больше недоступен. Выберите тариф и перейдите к оплате заново.' });
                return;
            }
            this.setState({ error: 'Не удалось подтвердить оплату. Повторите попытку или обновите страницу.' });
        } finally {
            this.setState({ pending: false });
        }
    };

    close = () => {
        if (!this.state.pending) this.setState({ payment: null, success: false, plans: [], error: '' });
    };

    renderPayment(plan: PromotionPlan) {
        const { plans, payment, pending, error, card } = this.state;
        const checkout = !!payment;
        const price = priceText(plan);
        const term = duration(plan.days);
        const pendingLabel = checkout ? 'Проверяем оплату…' : 'Создаём платёж…';
        const title = error ? 'Оплата не прошла' : 'Оплата продвижения';
        const payLabel = error ? 'Повторить оплату' : `Оплатить ${price}`;
        const cards = ['4242', '0002'] as const;

        return (
            <Modal
                title={checkout ? title : 'Продвижение объявления'}
                description={checkout
                    ? (error ? undefined : `Продвижение на ${term}. Выберите тестовую карту.`)
                    : 'Объявление поднимется в ленте, а на карточке появится отметка «Продвигается».'}
                onClose={this.close}
                actions={<div class="promotion__actions">
                    <Button block disabled={pending}
                        text={pending ? pendingLabel : checkout ? payLabel : 'Перейти к оплате'}
                        onClick={checkout ? this.pay : this.checkout} />
                    <small class="promotion__note">Тестовая оплата, деньги не спишутся</small>
                </div>}
            >
                {error && <p role="alert" class="promotion__error">{error}</p>}
                {checkout ? cards.map(number => (
                    <label class="promotion__option" key={number}>
                        <input class="promotion__radio" type="radio" name="promotion-card" value={number} checked={card === number}
                            disabled={pending} onChange={() => this.setState({ card: number })} />
                        <span>Тестовая карта **** {number}
                            <small class="promotion__note">{number === '4242' ? 'Оплата пройдёт успешно' : 'Покажет ошибку оплаты'}</small>
                        </span>
                    </label>
                )) : plans.map(option => (
                    <label class="promotion__option" key={option.days}>
                        <input class="promotion__radio" type="radio" name="promotion-plan" value={String(option.days)}
                            checked={option.days === plan.days} disabled={pending}
                            onChange={() => this.setState({ days: option.days, error: '' })} />
                        <span>{duration(option.days)}
                            <small class="promotion__note">При оплате сейчас — до {endDate(option.days)}</small>
                        </span>
                        <strong class="promotion__price">{priceText(option)}</strong>
                    </label>
                ))}
                <strong class="promotion__total">К оплате {price}</strong>
            </Modal>
        );
    }

    render() {
        const { listing, disabled } = this.props;
        const { days, plans, pending, error, success } = this.state;
        const plan = plans.find(item => item.days === days);
        const until = listing.promoted_until && Date.parse(listing.promoted_until) > Date.now()
            ? listing.promoted_until : this.state.expiresAt;
        if (until && Date.parse(until) > Date.now()) {
            const date = new Date(until).toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' });
            return <div class="listing-price-card__active-promotion">
                <p class="listing-price-card__promotion" role="status">Продвижение действует до {date}</p>
                {success && <Modal title="Продвижение подключено" onClose={this.close}
                    description={`Оплата прошла. До ${date} объявление будет выше в ленте с отметкой «Продвигается».`}
                    actions={<Button block text="Готово" onClick={this.close} />} />}
            </div>;
        }

        return <div class="promotion">
            <button type="button" class="listing-price-card__promote" disabled={disabled || pending || !!plan}
                onClick={this.start}>{pending && !plan ? 'Загрузка…' : 'Продвинуть'}</button>
            {plan ? this.renderPayment(plan)
                : error && <p class="listing-price-card__error" role="alert">{error}</p>}
        </div>;
    }
}
