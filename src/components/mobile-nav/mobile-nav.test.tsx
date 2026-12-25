import { expect, it } from 'vitest';
import { render } from 'goget-vdom';
import { MobileNav } from './mobile-nav';

it('отмечает текущую вкладку и показывает пять ссылок', () => {
    const root = document.createElement('div');
    render(root, <MobileNav active="/favorites" user={null} />);

    const links = Array.from(root.querySelectorAll('a'));
    expect(links.map(link => link.textContent?.trim())).toEqual([
        'Главная', 'Корзина', 'Разместить', 'Избранное', 'Профиль',
    ]);
    expect(links[1].getAttribute('href')).toBe('/cart');
    expect(links[2].getAttribute('aria-label')).toBe('Разместить объявление');
    expect(links[4].querySelector('svg')).not.toBeNull();
    const current = root.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].getAttribute('href')).toBe('/favorites');
});

it('показывает аватар вместо иконки профиля у авторизованного', () => {
    const root = document.createElement('div');
    render(root, <MobileNav active="/" user={{ id: 1, first_name: 'Анна', email: 'a@b.c' }} />);

    const profile = root.querySelector('a[href="/profile"]');
    expect(profile?.querySelector('[aria-hidden="true"] .user-avatar')).not.toBeNull();
    expect(profile?.querySelector('.mobile-nav__label')?.textContent).toBe('Профиль');
});
