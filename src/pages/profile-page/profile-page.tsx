import { loginUrl } from 'goget-router';
import { getMe, getMyListingsCount, getSeller } from '@/lib/api';
import { formatRating, formatSinceYear, plural, showToast } from '@/lib/core';
import { handleLogout } from '@/app/auth';
import { EmptyState } from '@/components/empty-state/empty-state';
import './profile-page.scss';

export async function loadProfileOverview() {
    const profile = await getMe();
    if (!profile) return { profile, count: null, sales: null };
    const [count, seller] = await Promise.all([
        getMyListingsCount().catch(() => null),
        getSeller(profile.id).catch(() => null),
    ]);
    return { profile, count, sales: seller?.completed_sales_count ?? null };
}

export function ProfilePage({ profile, count, sales }: Awaited<ReturnType<typeof loadProfileOverview>>) {
    return <section class="profile-page">
        <h1>Профиль</h1>
        {profile ? <>
            <h2>{profile.first_name || profile.email}</h2>
            <p>{[`На GoGet с ${formatSinceYear(profile.created_at)}`, profile.city?.name].filter(Boolean).join(' · ')}</p>
            <div class="profile-page__stats">
                <div class="profile-page__stat"><strong>★ {formatRating(profile.rating)}</strong>
                    {profile.reviews_count} {plural(profile.reviews_count, ['отзыв', 'отзыва', 'отзывов'])}</div>
                {sales !== null && <div class="profile-page__stat"><strong>{sales}</strong>
                    {plural(sales, ['завершённая продажа', 'завершённые продажи', 'завершённых продаж'])}</div>}
            </div>
            <nav class="profile-page__menu" aria-label="Разделы профиля">
                <a class="profile-page__link" href="/profile/listings" data-link>Мои объявления <span>{count}</span></a>
                <a class="profile-page__link" href="/profile/messages" data-link>Сообщения</a>
                <a class="profile-page__link" href="/profile/orders" data-link>Покупки</a>
                <a class="profile-page__link" href={`/seller/${profile.id}/reviews`} data-link>Отзывы обо мне</a>
                <a class="profile-page__link" href="/profile/addresses" data-link>Адреса доставки</a>
                <a class="profile-page__link" href="/profile/edit" data-link>Редактировать профиль</a>
                {profile.is_moderator && <a class="profile-page__link" href="/profile/moderation" data-link>Модерация</a>}
                <button class="profile-page__logout" onClick={() => void handleLogout().catch(() => showToast('Не удалось выйти', 'error'))}>Выйти</button>
            </nav>
        </> : <div class="profile-page__guest"><EmptyState title="Войдите в аккаунт"
            text="Чтобы продавать, покупать и видеть свои заказы" action={{ label: 'Войти', href: loginUrl() }} /></div>}
    </section>;
}
