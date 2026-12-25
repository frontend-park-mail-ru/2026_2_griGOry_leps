import { loginUrl } from 'goget-router';
import './guest-state.scss';

type GuestSection = 'cart' | 'favorites' | 'create' | 'profile';
type StateSection = GuestSection | 'messages';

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

interface AccountStateProps {
    section: StateSection;
    title: string;
    text: string;
    action: { label: string; href: string };
}

export function AccountState({ section, title, text, action }: AccountStateProps) {
    const path = section === 'messages'
        ? 'M20 11.5a7.5 7.5 0 0 1-7.5 7.5 9 9 0 0 1-3.5-.7L4 20l1.5-4A7.5 7.5 0 1 1 20 11.5ZM8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01'
        : sections[section].path;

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
            <h2 class="guest-state__title">{title}</h2>
            <p class="guest-state__text">{text}</p>
            <a class="guest-state__action" href={action.href} data-link>
                {action.label}
            </a>
        </div>
    );
}

export function GuestState({ section }: { section: GuestSection }) {
    return <AccountState section={section} title="Войдите в аккаунт"
        text={sections[section].text} action={{ label: 'Войти', href: loginUrl() }} />;
}
