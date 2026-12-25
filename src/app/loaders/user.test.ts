import { afterEach, expect, it, vi } from 'vitest';
import { checkResetToken } from '@/lib/api';
import { captureMailToken, takeMailToken } from '@/lib/user';
import { loadResetPassword } from './user';

vi.mock('@/lib/api', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/api')>(),
    checkResetToken: vi.fn(),
}));

afterEach(() => {
    history.replaceState(null, '', '/');
    vi.clearAllMocks();
});

it.each(['#token=a%26b', '?token=a%26b'])('убирает токен из ссылки %s до запроса', async suffix => {
    history.replaceState({ routerPosition: 5 }, '', '/reset-password' + suffix);
    vi.mocked(checkResetToken).mockImplementationOnce(async () => {
        expect(location.href).not.toContain('token');
        expect(history.state).toEqual({ routerPosition: 5 });
        return 'anna@example.test';
    });
    expect(await loadResetPassword()).toEqual({ token: 'a&b', email: 'anna@example.test' });
    expect(checkResetToken).toHaveBeenCalledWith('a&b');
    expect(await loadResetPassword()).toEqual({ token: '', email: null });
    expect(checkResetToken).toHaveBeenCalledTimes(1);
});

it('использует новый формат при наличии двух токенов, очищает оба и сохраняет остальные параметры', async () => {
    history.replaceState(null, '', '/reset-password?lang=ru&token=old#token=new');
    vi.mocked(checkResetToken).mockResolvedValueOnce('anna@example.test');
    await loadResetPassword();
    expect(checkResetToken).toHaveBeenCalledWith('new');
    expect(location.search).toBe('?lang=ru');
    expect(location.hash).toBe('');
});

it('при запуске очищает URL до загрузки профиля и отдаёт токен только один раз', () => {
    history.replaceState(null, '', '/reset-password#token=private');
    captureMailToken();
    expect(location.hash).toBe('');
    expect(takeMailToken()).toBe('private');
    expect(takeMailToken()).toBe('');
});

it('не передаёт токен из письма на другую страницу', () => {
    history.replaceState(null, '', '/reset-password#token=private');
    captureMailToken();
    history.replaceState(null, '', '/verify-email');
    expect(takeMailToken()).toBe('');
});
