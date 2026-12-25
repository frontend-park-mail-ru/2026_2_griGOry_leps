import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'goget-vdom';
import { ApiError, type Profile } from '@/lib/api';
import { AVATAR_COLORS, getAvatarColor } from '@/components/user-avatar/user-avatar';
import { ProfileEditPage } from './profile-edit-page';

const api = vi.hoisted(() => ({
    getMe: vi.fn(),
    cancelEmailChange: vi.fn(),
    resendVerification: vi.fn(),
    getMyListingsCount: vi.fn(),
    getAddresses: vi.fn(),
    updateProfile: vi.fn(),
    getSellerAutoReply: vi.fn(),
    saveSellerAutoReply: vi.fn(),
    uploadAvatar: vi.fn(),
}));

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    ...api,
}));

const profile: Profile = {
    id: 7,
    email: 'ivan@example.com',
    first_name: 'иван',
    phone: '+79990000000',
    email_verified: true,
    pending_email: null,
    phone_verified: true,
    city: { id: 1, name: 'Москва' },
    about: 'Продаю вещи после переезда',
    avatar_url: null,
    rating: 4.9,
    reviews_count: 12,
    created_at: '2024-03-05T10:00:00Z',
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

let root: HTMLElement;

function renderPage(data: Profile = profile) {
    render(root, <ProfileEditPage profile={data} onLogout={async () => {}} />);
}

function query<T extends HTMLElement>(selector: string): T {
    const el = root.querySelector<T>(selector);
    expect(el).not.toBeNull();
    return el!;
}

function type(selector: string, value: string) {
    const input = query<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function submit() {
    query<HTMLButtonElement>('.profile-edit__save').click();
    await tick();
}

function chooseFile(file: File) {
    const input = query<HTMLInputElement>('.avatar-uploader__file');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

beforeEach(() => {
    vi.clearAllMocks();
    api.getMyListingsCount.mockResolvedValue(4);
    api.getSellerAutoReply.mockResolvedValue({ enabled: false, text: '' });
    api.getAddresses.mockResolvedValue([
        { id: 1, city: 'Москва', street: 'ул. Тверская', house: 'д. 12', apartment: '34', comment: '', is_default: true },
    ]);
    root = document.createElement('div');
    document.body.innerHTML = '';
    document.body.appendChild(root);
});

it('содержит ссылку для возврата в профиль', () => {
    renderPage();
    expect(root.querySelector('.profile-layout__back')?.getAttribute('href')).toBe('/profile');
});

describe('Автоответ продавца', () => {
    it('проверяет пустой текст, сохраняет черновик при ошибке и повторяет сохранение', async () => {
        renderPage();
        await tick();

        const card = query('form[aria-labelledby="seller-auto-reply-title"]');
        const save = query<HTMLButtonElement>('form[aria-labelledby="seller-auto-reply-title"] button[type="submit"]');
        query<HTMLInputElement>('[name="auto_reply_enabled"]').click();
        await tick();
        save.click();
        await tick();
        expect(card.textContent).toContain('Напишите текст автоответа');
        expect(api.saveSellerAutoReply).not.toHaveBeenCalled();

        type('#seller-auto-reply-text', '🌙'.repeat(501));
        await tick();
        save.click();
        await tick();
        expect(card.textContent).toContain('Введите обычный текст до 500 символов');
        expect(api.saveSellerAutoReply).not.toHaveBeenCalled();

        const text = '🌙'.repeat(500);
        api.saveSellerAutoReply.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ enabled: true, text });
        type('#seller-auto-reply-text', text);
        await tick();
        expect(card.textContent).toContain('500 / 500');
        save.click();
        await tick();
        expect(card.textContent).toContain('Не удалось сохранить автоответ');
        expect(query<HTMLTextAreaElement>('#seller-auto-reply-text').value).toBe(text);
        save.click();
        await tick();
        expect(card.textContent).toContain('Автоответ сохранён');
        expect(api.saveSellerAutoReply).toHaveBeenLastCalledWith({ enabled: true, text });
        expect(api.updateProfile).not.toHaveBeenCalled();
    });

    it('повторяет сохранение после таймаута, когда настройки вернулись к исходным', async () => {
        const original = { enabled: false, text: 'Отвечу вечером' };
        api.getSellerAutoReply.mockResolvedValueOnce(original);
        api.saveSellerAutoReply
            .mockRejectedValueOnce(new Error('timeout'))
            .mockResolvedValueOnce(original);
        renderPage();
        await tick();

        const card = query('form[aria-labelledby="seller-auto-reply-title"]');
        const save = query<HTMLButtonElement>('form[aria-labelledby="seller-auto-reply-title"] button[type="submit"]');
        const checkbox = query<HTMLInputElement>('[name="auto_reply_enabled"]');
        expect(save.disabled).toBe(true);

        checkbox.click();
        await tick();
        save.click();
        await tick();
        expect(api.saveSellerAutoReply).toHaveBeenNthCalledWith(1, { ...original, enabled: true });
        expect(card.textContent).toContain('Не удалось сохранить автоответ');

        checkbox.click();
        await tick();
        expect(save.disabled).toBe(false);
        save.click();
        await tick();
        expect(api.saveSellerAutoReply).toHaveBeenNthCalledWith(2, original);
        expect(card.textContent).toContain('Автоответ сохранён');
        expect(save.disabled).toBe(true);
    });

    it('повторно загружает настройки и сохраняет текст при выключении', async () => {
        const text = 'Отвечу вечером';
        api.getSellerAutoReply.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ enabled: true, text });
        api.saveSellerAutoReply.mockResolvedValueOnce({ enabled: false, text });
        renderPage();
        await tick();

        const selector = 'form[aria-labelledby="seller-auto-reply-title"]';
        expect(query(selector).textContent).toContain('Не удалось загрузить автоответ');
        query<HTMLButtonElement>(selector + ' button').click();
        await tick();

        const checkbox = query<HTMLInputElement>('[name="auto_reply_enabled"]');
        expect(checkbox.checked).toBe(true);
        checkbox.click();
        await tick();
        query<HTMLButtonElement>(selector + ' button[type="submit"]').click();
        await tick();
        expect(api.saveSellerAutoReply).toHaveBeenCalledWith({ enabled: false, text });
        expect(query<HTMLTextAreaElement>('#seller-auto-reply-text').value).toBe(text);
    });
});

describe('ProfileEditPage', () => {
    it('заполняет форму данными профиля и показывает букву вместо фото', async () => {
        renderPage();
        await tick();

        expect(query<HTMLInputElement>('#profile-first-name').value).toBe('иван');
        expect(query<HTMLInputElement>('#profile-phone').value).toBe('+79990000000');
        expect(query<HTMLInputElement>('#profile-city').value).toBe('Москва');
        expect(query('#profile-about ~ .textarea-field__counter').textContent).toBe('26 / 500');
        expect(query('.profile-sidebar__menu-item--active').textContent).toBe('Настройки');
        expect(query('.profile-sidebar__menu-count').textContent).toBe('4');

        const avatar = query('.avatar-uploader__avatar');
        expect(avatar.textContent).toBe('И');
        expect(avatar.style.backgroundColor).not.toBe('');
    });

    it('сохраняет изменения и показывает уведомление', async () => {
        api.updateProfile.mockResolvedValue({ ...profile, first_name: 'Пётр', city: { id: 2, name: 'Казань' } });
        renderPage();
        await tick();

        type('#profile-first-name', '  Пётр  ');
        type('#profile-city', ' казань ');
        await submit();

        expect(api.updateProfile).toHaveBeenCalledWith({
            first_name: 'Пётр',
            phone: '+79990000000',
            email: 'ivan@example.com',
            city: 'казань',
            about: 'Продаю вещи после переезда',
        });
        expect(query<HTMLInputElement>('#profile-city').value).toBe('Казань');
        expect(query('.toast--success .toast__icon').textContent).toBe('✓');
        expect(query('.toast--success .toast__message').textContent).toBe('Изменения сохранены');
        expect(query('.profile-sidebar__name').textContent).toBe('Пётр');
        expect(query<HTMLInputElement>('#profile-first-name').value).toBe('Пётр');
    });

    it('блокирует кнопку, пока профиль сохраняется', async () => {
        api.updateProfile.mockReturnValue(new Promise(() => {}));
        renderPage();
        await tick();

        await submit();

        const save = query<HTMLButtonElement>('.profile-edit__save');
        expect(save.disabled).toBe(true);
        expect(save.textContent).toBe('Сохраняем…');
        expect(query<HTMLButtonElement>('.profile-edit__cancel').disabled).toBe(true);
    });

    it('прячет уведомление через 4 секунды', async () => {
        vi.useFakeTimers();
        try {
            api.updateProfile.mockResolvedValue(profile);
            renderPage();
            await vi.advanceTimersByTimeAsync(0);

            query<HTMLButtonElement>('.profile-edit__save').click();
            await vi.advanceTimersByTimeAsync(0);
            expect(root.querySelector('.toast--success')).not.toBeNull();

            await vi.advanceTimersByTimeAsync(3999);
            expect(root.querySelector('.toast--success')).not.toBeNull();

            await vi.advanceTimersByTimeAsync(1);
            expect(root.querySelector('.toast')).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it('не отправляет форму с ошибками и подсвечивает поля', async () => {
        renderPage();
        await tick();

        type('#profile-first-name', '');
        type('#profile-email', 'ivan@');
        await submit();

        expect(api.updateProfile).not.toHaveBeenCalled();
        expect(query('[data-error-for="first_name"]').textContent).toBe('Введите имя');
        expect(query('[data-error-for="email"]').textContent).toBe('Введите корректный email');
        expect(root.querySelector('.toast')).toBeNull();
    });

    it('показывает ошибку бэка под полем', async () => {
        api.updateProfile.mockRejectedValue(new ApiError(409, { field: 'email', reason: 'email is taken' }));
        renderPage();
        await tick();

        await submit();

        expect(query('[data-error-for="email"]').textContent).toBe('Этот email уже занят другим пользователем');
    });

    it('показывает уведомление об ошибке сервера', async () => {
        api.updateProfile.mockRejectedValue(new ApiError(500));
        renderPage();
        await tick();

        await submit();

        expect(query('.toast--error .toast__icon').textContent).toBe('!');
        expect(query('.toast--error .toast__message').textContent).toBe('Не удалось сохранить изменения. Попробуйте ещё раз');
        expect(query('.toast--error').getAttribute('role')).toBe('alert');
        expect(query<HTMLButtonElement>('.profile-edit__save').disabled).toBe(false);
        expect(query<HTMLInputElement>('#profile-first-name').value).toBe('иван');
    });

    it('показывает уведомление, если нет связи с сервером', async () => {
        api.updateProfile.mockRejectedValue(new ApiError(0, { network: true }));
        renderPage();
        await tick();

        await submit();

        expect(query('.toast--error .toast__message').textContent).toBe('Нет соединения с сервером. Проверьте интернет');
    });

    it('после ошибки повторное сохранение заменяет уведомление на успешное', async () => {
        api.updateProfile.mockRejectedValueOnce(new ApiError(500)).mockResolvedValueOnce(profile);
        renderPage();
        await tick();

        await submit();
        expect(root.querySelector('.toast--error')).not.toBeNull();

        await submit();
        expect(root.querySelector('.toast--error')).toBeNull();
        expect(root.querySelectorAll('.toast')).toHaveLength(1);
        expect(query('.toast--success .toast__message').textContent).toBe('Изменения сохранены');
    });

    it('«Отмена» возвращает исходные значения', async () => {
        renderPage();
        await tick();

        type('#profile-first-name', 'Другое имя');
        query<HTMLButtonElement>('.profile-edit__cancel').click();
        await tick();

        expect(query<HTMLInputElement>('#profile-first-name').value).toBe('иван');
    });

    it('загружает новую аватарку', async () => {
        api.uploadAvatar.mockResolvedValue({ avatar_url: '/uploads/avatar.png' });
        renderPage();
        await tick();

        chooseFile(new File(['png'], 'avatar.png', { type: 'image/png' }));
        await tick();

        expect(api.uploadAvatar).toHaveBeenCalledTimes(1);
        expect(query<HTMLImageElement>('img.avatar-uploader__avatar').getAttribute('src')).toBe('http://localhost:8080/uploads/avatar.png');
        expect(query<HTMLImageElement>('img.profile-sidebar__avatar').getAttribute('src')).toBe('http://localhost:8080/uploads/avatar.png');
    });

    it('не загружает файл неподходящего формата', async () => {
        renderPage();
        await tick();

        chooseFile(new File(['gif'], 'avatar.gif', { type: 'image/gif' }));
        await tick();

        expect(api.uploadAvatar).not.toHaveBeenCalled();
        expect(query('.avatar-uploader__hint--error').textContent).toBe('Можно загрузить только JPG или PNG');
    });
});

describe('ProfileEditPage: город и адреса', () => {
    it('город — обычное поле: проверяет ввод и показывает ошибку бэка', async () => {
        api.updateProfile.mockRejectedValue(new ApiError(400, { field: 'city', reason: 'city must be 1-100 letters' }));
        renderPage();
        await tick();

        type('#profile-city', 'Москва 2');
        await submit();
        expect(api.updateProfile).not.toHaveBeenCalled();
        expect(query('[data-error-for="city"]').textContent).toBe('Только буквы, пробел, точка, дефис и апостроф');

        type('#profile-city', 'Тверь');
        await submit();
        expect(api.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ city: 'Тверь' }));
        expect(query('[data-error-for="city"]').textContent).not.toBe('');
    });

    it('пустой город убирает его из профиля', async () => {
        api.updateProfile.mockResolvedValue({ ...profile, city: null });
        renderPage();
        await tick();

        type('#profile-city', '  ');
        await submit();

        expect(api.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ city: '' }));
        expect(query<HTMLInputElement>('#profile-city').value).toBe('');
    });

    it('показывает основной адрес и ведёт на страницу адресов', async () => {
        renderPage();
        await tick();

        const sections = [...root.querySelectorAll('.profile-edit__section')];
        const addresses = sections.find((el) => el.textContent?.includes('Адреса доставки'))!;
        expect(addresses.querySelector('.profile-edit__section-caption')?.textContent)
            .toBe('Москва, ул. Тверская, д. 12, кв. 34 (основной)');
        expect(addresses.querySelector('a.profile-edit__section-action')?.getAttribute('href')).toBe('/profile/addresses');
    });

    it('предлагает добавить адрес, если адресов нет', async () => {
        api.getAddresses.mockResolvedValue([]);
        renderPage();
        await tick();

        expect(root.textContent).toContain('Пока нет сохранённых адресов');
        expect(query('a.profile-edit__section-action').textContent).toBe('Добавить адрес');
    });
});

describe('ProfileEditPage: ошибки загрузки фото', () => {
    it('показывает ошибку бэка, если файл слишком большой', async () => {
        api.uploadAvatar.mockRejectedValue(new ApiError(413));
        renderPage();
        await tick();

        chooseFile(new File(['png'], 'avatar.png', { type: 'image/png' }));
        await tick();

        expect(query('.avatar-uploader__hint--error').textContent).toBe('Файл больше 5 МБ. Выберите фото поменьше');
        expect(query('.avatar-uploader__avatar').textContent).toBe('И');
    });

    it('не отправляет файл больше 5 МБ', async () => {
        renderPage();
        await tick();

        const file = new File(['png'], 'big.png', { type: 'image/png' });
        Object.defineProperty(file, 'size', { value: 5 * 1024 * 1024 + 1 });
        chooseFile(file);
        await tick();

        expect(api.uploadAvatar).not.toHaveBeenCalled();
        expect(query('.avatar-uploader__hint--error').textContent).toBe('Файл больше 5 МБ. Выберите фото поменьше');
    });
});

describe('getAvatarColor', () => {
    it('даёт один и тот же цвет из палитры для одного пользователя', () => {
        expect(getAvatarColor(7)).toBe(getAvatarColor(7));
        expect(AVATAR_COLORS).toContain(getAvatarColor(123));
        expect(AVATAR_COLORS.length).toBeLessThanOrEqual(10);
    });

    it('показывает, что новая почта ждёт подтверждения, и отменяет смену', async () => {
        const pending = { ...profile, pending_email: 'new@example.com' };
        api.cancelEmailChange.mockResolvedValue(undefined);
        api.getMe.mockResolvedValue(profile);
        renderPage(pending);
        await tick();

        expect(query<HTMLInputElement>('#profile-email').value).toBe('new@example.com');
        expect(root.textContent).toContain('Подтвердите новую почту: отправили письмо на new@example.com');
        expect(root.textContent).toContain('уведомления приходят на ivan@example.com');

        const cancel = [...root.querySelectorAll<HTMLButtonElement>('.profile-edit__email-action')].find((b) => b.textContent?.includes('Отменить'));
        cancel!.click();
        await tick();
        await tick();

        expect(api.cancelEmailChange).toHaveBeenCalled();
        expect(query<HTMLInputElement>('#profile-email').value).toBe('ivan@example.com');
        expect(root.querySelector('.alert-banner')).toBeNull();
    });

    it('просит подтвердить почту и отправляет письмо ещё раз', async () => {
        api.resendVerification.mockResolvedValue('ivan@example.com');
        renderPage({ ...profile, email_verified: false });
        await tick();

        expect(root.textContent).toContain('Подтвердите почту: отправили письмо на ivan@example.com');
        query<HTMLButtonElement>('.profile-edit__email-action').click();
        await tick();

        expect(api.resendVerification).toHaveBeenCalled();
        expect(root.textContent).toContain('Отправили письмо на ivan@example.com');
    });

    it('после подтверждения новой почты показывает подсказку', async () => {
        history.replaceState({}, '', '/profile/edit?email=confirmed');
        renderPage();
        await tick();

        expect(query('.profile-edit__email-confirmed').textContent).toContain('Почта подтверждена');
        history.replaceState({}, '', '/');
    });
});
