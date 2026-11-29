import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import type { User } from '@/lib/api';
import { ProfileMenu } from './profile-menu';

const user = { id: 1, first_name: 'Анна', email: 'a@b.c', avatar_url: null } as unknown as User;
let root: HTMLElement;

beforeEach(() => {
    document.body.replaceChildren();
    root = document.createElement('div');
    document.body.append(root);
});

const toggle = () => root.querySelector<HTMLButtonElement>('.profile-menu__toggle')!;
const items = () => root.querySelectorAll('.profile-menu__item');

it('открывается по клику и закрывается кликом снаружи', async () => {
    render(root, <ProfileMenu user={user} onLogout={vi.fn()} />);
    expect(root.querySelector('.profile-menu__panel')).toBeNull();

    toggle().click();
    await vi.waitFor(() => expect(root.querySelector('.profile-menu__panel')).not.toBeNull());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');

    document.body.click();
    await vi.waitFor(() => expect(root.querySelector('.profile-menu__panel')).toBeNull());
});

it('ставит data-link на ссылки только при клиентской навигации', async () => {
    render(root, <ProfileMenu user={user} onLogout={vi.fn()} clientNavigation />);
    toggle().click();
    await vi.waitFor(() => expect(items()).toHaveLength(3));
    expect(root.querySelector('a[href="/profile/edit"]')?.hasAttribute('data-link')).toBe(true);
});

it('показывает ошибку, если выйти не удалось', async () => {
    const onLogout = vi.fn().mockRejectedValue(new Error('fail'));
    render(root, <ProfileMenu user={user} onLogout={onLogout} />);
    toggle().click();
    await vi.waitFor(() => expect(items()).toHaveLength(3));

    (items()[2] as HTMLButtonElement).click();
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')?.textContent).toContain('Не удалось выйти'));
    expect(onLogout).toHaveBeenCalledOnce();
});

it('закрывается, когда фокус уходит за пределы меню', async () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    render(root, <ProfileMenu user={user} onLogout={vi.fn()} />);
    toggle().click();
    await vi.waitFor(() => expect(root.querySelector('.profile-menu__panel')).not.toBeNull());

    outside.focus();
    await vi.waitFor(() => expect(root.querySelector('.profile-menu__panel')).toBeNull());
});
