import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { getMe } from '@/lib/api';
import { searchEntries, saveEntry } from './api';

vi.mock('./api', async (importOriginal) => ({
    ...await importOriginal<typeof import('./api')>(),
    searchEntries: vi.fn().mockResolvedValue([]),
    saveEntry: vi.fn(),
}));
vi.mock('@/lib/api', async (importOriginal) => ({
    ...await importOriginal<typeof import('@/lib/api')>(),
    getMe: vi.fn().mockRejectedValue(new Error('нет сессии')),
}));

const list = vi.mocked(searchEntries);
const scopeButton = () => document.querySelector<HTMLButtonElement>('#onlineconf-scope')!;
const input = () => document.querySelector<HTMLInputElement>('.entries-search input[type="search"]')!;
async function selectScope(scope: string) {
    scopeButton().click();
    await vi.waitFor(() => {
        expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    });
    Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
        .find(option => option.textContent?.trim() === scope)!.click();
}
const listen = vi.spyOn(window, 'addEventListener');

beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    list.mockReset().mockResolvedValue([]);
    vi.mocked(saveEntry).mockReset();
    document.body.innerHTML = '<div id="app"></div>';
});

afterEach(() => {
    render(document.getElementById('app')!, null);
    for (const [type, listener] of listen.mock.calls) {
        if (type === 'hashchange') window.removeEventListener(type, listener);
    }
});

it('использует меню магазина, закрывает его снаружи и по Escape', async () => {
    history.replaceState(null, '', '/admin/#flags');
    vi.mocked(getMe).mockResolvedValueOnce({
        id: 195, first_name: 'Демо', email: 'demo@example.com', phone: '+79000000000', email_verified: true,
        pending_email: null, phone_verified: false, city: null, about: '', avatar_url: null,
        rating: 0, reviews_count: 0, created_at: '2026-11-01T10:00:00Z',
    });
    await import('./main');
    const menu = () => document.querySelector('.profile-menu__panel');
    await vi.waitFor(() => expect(document.querySelector('.profile-menu__toggle')).not.toBeNull());
    const trigger = document.querySelector<HTMLButtonElement>('.profile-menu__toggle')!;
    trigger.click();
    await vi.waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'));
    expect(menu()?.querySelector('[href="/profile/edit"]')?.hasAttribute('data-link')).toBe(false);
    expect(menu()?.textContent).toContain('Мои объявления');
    expect(menu()?.textContent).toContain('Выйти');

    document.querySelector('main')!.click();
    await vi.waitFor(() => expect(menu()).toBeNull());
    trigger.click();
    await vi.waitFor(() => expect(menu()).not.toBeNull());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(menu()).toBeNull());
    expect(document.activeElement).toBe(trigger);
});

it('держит вкладку и фильтры в решётке', async () => {
    history.replaceState(null, '', '/admin/#flags?scope=search&name=sort');
    const length = history.length;
    await import('./main');

    await vi.waitFor(() => expect(list).toHaveBeenCalledWith({ kind: 'flag', scope: 'search', name: 'sort' }));
    expect(document.querySelector('h1')?.textContent).toBe('Фича-флаги');
    expect(scopeButton().textContent).toContain('search');
    expect(input().value).toBe('sort');

    input().value = 'price';
    input().dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.entries-search__form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(list).toHaveBeenLastCalledWith({ kind: 'flag', scope: 'search', name: 'price' }));
    expect(location.pathname + location.hash).toBe('/admin/#flags?scope=search&name=price');
    expect(history.length).toBe(length);

    location.hash = '#configs?name=limit';
    await vi.waitFor(() => expect(list).toHaveBeenLastCalledWith({ kind: 'config', name: 'limit' }));
    expect(document.querySelector('h1')?.textContent).toBe('Параметры');
    expect(input().value).toBe('limit');
});

it.each([
    ['flags', 'flag', 'Фича-флаги'],
    ['configs', 'config', 'Параметры'],
])('сбрасывает фильтры при нажатии на активную вкладку %s', async (tab, kind, title) => {
    history.replaceState(null, '', `/admin/#${tab}`);
    await import('./main');
    await vi.waitFor(() => expect(list).toHaveBeenCalledWith({ kind }));

    input().value = 'price';
    input().dispatchEvent(new Event('input', { bubbles: true }));
    await selectScope('search');
    await vi.waitFor(() => expect(list).toHaveBeenLastCalledWith({ kind, scope: 'search', name: 'price' }));
    const calls = list.mock.calls.length;
    document.querySelector<HTMLAnchorElement>(`.oc-nav__link[href="#${tab}"]`)!.click();

    await vi.waitFor(() => {
        expect(list).toHaveBeenCalledTimes(calls + 1);
        expect(list).toHaveBeenLastCalledWith({ kind });
        expect(input().value).toBe('');
        expect(scopeButton().textContent).toContain('Все скоупы');
    });
    expect(location.hash).toBe(`#${tab}`);
    expect(document.querySelector('h1')?.textContent).toBe(title);
});

it.each([true, false])('не меняет URL после сохранения на покинутой вкладке (размонтирована: %s)', async unmounted => {
    const dialog = HTMLDialogElement.prototype;
    const { showModal, close } = dialog;
    Object.assign(dialog, { showModal: vi.fn(), close: vi.fn() });
    let finish!: () => void;
    vi.mocked(saveEntry).mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));

    try {
        history.replaceState(null, '', '/admin/#configs');
        await import('./main');
        await vi.waitFor(() => expect(list).toHaveBeenCalledWith({ kind: 'config' }));
        document.querySelector<HTMLAnchorElement>('.oc-nav__link[href="#flags"]')!.click();
        await vi.waitFor(() => expect(document.querySelector('.oc-board__heading button')?.textContent)
            .toBe('+ Создать фича-флаг'));
        document.querySelector<HTMLButtonElement>('.oc-board__heading button')!.click();
        await vi.waitFor(() => expect(document.querySelector('dialog')).not.toBeNull());
        const scope = document.querySelector<HTMLButtonElement>('#oc-editor-scope')!;
        scope.click();
        await vi.waitFor(() => expect(document.querySelector('#oc-editor-scope-list')).not.toBeNull());
        document.querySelector<HTMLElement>('.oc-editor__title')!.click();
        await vi.waitFor(() => expect(document.querySelector('#oc-editor-scope-list')).toBeNull());
        scope.click();
        await vi.waitFor(() => expect(document.querySelector('#oc-editor-scope-list')).not.toBeNull());
        [...document.querySelectorAll<HTMLElement>('#oc-editor-scope-list [role="option"]')]
            .find(option => option.textContent?.trim() === 'search')!.click();
        await vi.waitFor(() => expect(scope.textContent).toContain('search'));

        const name = document.querySelector<HTMLInputElement>('#oc-name')!;
        name.value = 'price_sort';
        name.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('dialog form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(saveEntry).toHaveBeenCalledWith('flag', {
            name: 'price_sort',
            scope: 'search',
            value: { rollout_percent: 0, included_user_ids: [], excluded_user_ids: [] },
        }, undefined));

        if (unmounted) {
            history.back();
            await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('Параметры'));
        } else {
            // Между сменой URL браузером и событием hashchange ответ уже может прийти.
            history.replaceState({ destination: true }, '', '/admin/#configs');
        }
        const state = history.state;
        const length = history.length;
        const calls = list.mock.calls.length;
        finish();
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(location.hash).toBe('#configs');
        expect(history.state).toEqual(state);
        expect(history.length).toBe(length);
        expect(list).toHaveBeenCalledTimes(calls);
        if (!unmounted) window.dispatchEvent(new HashChangeEvent('hashchange'));
        await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('Параметры'));
    } finally {
        render(document.getElementById('app')!, null);
        Object.assign(dialog, { showModal, close });
    }
});
