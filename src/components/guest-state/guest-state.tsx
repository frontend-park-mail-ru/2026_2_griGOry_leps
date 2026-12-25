import { loginUrl } from 'goget-router';
import './guest-state.scss';

type GuestSection = 'cart' | 'favorites' | 'create' | 'profile';

const sections = {
    cart: {
        text: 'Войдите, чтобы сохранять товары в корзине и оформлять заказы',
        path: 'M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6.2 M10.9 19a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0 M18.4 19a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0',
    },
    favorites: {
        text: 'Сохраняйте понравившиеся объявления и возвращайтесь к ним в любое время',
        path: 'M12 21 3.8 13A5.5 5.5 0 0 1 12 5.7 5.5 5.5 0 0 1 20.2 13Z',
    },
    create: {
        text: 'Войдите, чтобы размещать объявления и продавать свои вещи',
        path: 'M12 5v14M5 12h14',
    },
    profile: {
        text: 'Управляйте объявлениями, покупками и заказами в личном кабинете',
        path: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
    },
};

export function GuestState({ section }: { section: GuestSection }) {
    const { text, path } = sections[section];

    return (
        <div class="guest-state">
            <div class="guest-state__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="36" height="36"
                    fill="none" stroke="currentColor"
                    stroke-width="1.8" stroke-linecap="round"
                    stroke-linejoin="round">
                    <path d={path} />
                </svg>
            </div>
            <h2 class="guest-state__title">Войдите в аккаунт</h2>
            <p class="guest-state__text">{text}</p>
            <a class="guest-state__action" href={loginUrl()} data-link>
                Войти
            </a>
        </div>
    );
}
