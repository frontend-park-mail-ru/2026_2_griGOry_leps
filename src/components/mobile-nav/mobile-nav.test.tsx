import { expect, it } from 'vitest';
import { render } from 'goget-vdom';
import { MobileNav } from './mobile-nav';

it('отмечает текущую вкладку и показывает пять ссылок', () => {
    const root = document.createElement('div');
    render(root, <MobileNav active="/favorites" user={null} />);

    expect(root.querySelectorAll('a')).toHaveLength(5);
    const current = root.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].getAttribute('href')).toBe('/favorites');
});

it('показывает аватар вместо иконки профиля у авторизованного', () => {
    const root = document.createElement('div');
    render(root, <MobileNav active="/" user={{ id: 1, first_name: 'Анна', email: 'a@b.c' }} />);

    expect(root.querySelector('a[href="/profile"] .user-avatar')).not.toBeNull();
});
