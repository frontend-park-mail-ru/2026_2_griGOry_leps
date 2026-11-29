import { expect, it } from 'vitest';
import { render } from 'goget-vdom';
import type { Profile } from '@/lib/api';
import { ProfilePage } from './profile-page';

const profile = {
    id: 1,
    first_name: 'Анна',
    email: 'a@b.c',
    rating: 4.5,
    reviews_count: 2,
    created_at: '2025-01-10T10:00:00Z',
    city: { id: 1, name: 'Москва' },
    is_moderator: false,
} as unknown as Profile;

it('предлагает войти, если пользователь не авторизован', () => {
    const root = document.createElement('div');
    render(root, <ProfilePage profile={null} count={null} sales={null} />);

    expect(root.textContent).toContain('Войдите в аккаунт');
    expect(root.querySelector('.profile-page__menu')).toBeNull();
});

it('показывает разделы профиля и скрывает модерацию у обычного пользователя', () => {
    const root = document.createElement('div');
    render(root, <ProfilePage profile={profile} count={3} sales={5} />);

    expect(root.textContent).toContain('Анна');
    expect(root.querySelector('a[href="/profile/listings"]')?.textContent).toContain('3');
    expect(root.querySelector('a[href="/profile/addresses"]')).not.toBeNull();
    expect(root.querySelector('a[href="/profile/moderation"]')).toBeNull();
});
