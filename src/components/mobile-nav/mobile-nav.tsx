import { UserAvatar, type AvatarUser } from '@/components/user-avatar/user-avatar';
import './mobile-nav.scss';

const tabs = [
    { href: '/', label: 'Главная', path: 'M3 10.5 12 3l9 7.5V21h-7v-7h-4v7H3z' },
    { href: '/cart', label: 'Корзина', path: 'M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6.2 M10.9 19a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0 M18.4 19a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0'},
    { href: '/listing/new', label: 'Разместить', accessibleLabel: 'Разместить объявление', path: 'M12 5v14M5 12h14' },
    { href: '/favorites', label: 'Избранное', path: 'M12 21 3.8 13A5.5 5.5 0 0 1 12 5.7 5.5 5.5 0 0 1 20.2 13Z' },
    { href: '/profile', label: 'Профиль', path: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2' },
];

interface MobileNavProps {
    active: string;
    user: AvatarUser | null;
    cartCount?: number;
}

export function MobileNav({ active, user, cartCount = 0}: MobileNavProps) {
    return (
        <nav class="mobile-nav" aria-label="Основная навигация">
            {tabs.map(({ href, label, accessibleLabel, path }) => {
                return (
                    <a key={href} class="mobile-nav__link" href={href} data-link
                        aria-label={accessibleLabel} aria-current={active === href ? 'page' : undefined}>
                        <span class={href === '/listing/new' ? 'mobile-nav__icon mobile-nav__icon--create' : 'mobile-nav__icon'}
                            aria-hidden="true">
                            {href === '/profile' && user ? <UserAvatar user={user} class="mobile-nav__avatar" /> : (
                                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
                                    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                                    <path d={path} />
                                </svg>
                            )}
                            {href === '/cart' && cartCount > 0 && (
                                <span class="mobile-nav__badge">
                                    {cartCount > 99 ? '99+' : cartCount}
                                </span>
                            )}
                        </span>
                        <span class="mobile-nav__label">{label}</span>
                    </a>
                );
            })}
        </nav>
    );
}
