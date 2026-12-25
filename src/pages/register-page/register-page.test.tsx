import { afterEach, expect, it } from 'vitest';
import { render } from 'goget-vdom';
import { RegisterPage } from './register-page';

const root = document.createElement('div');

afterEach(() => render(root, null));

it.each(['хуй', 'Иван x.у-й', 'FUCK'])('подсвечивает имя с матом сразу при вводе (%s)', async (value) => {
    render(root, <RegisterPage />);
    const name = root.querySelector<HTMLInputElement>('input[name="first_name"]')!;
    const error = root.querySelector('[data-error-for="first_name"]')!;

    name.value = value;
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(error.textContent).toBe('Имя должно быть без ненормативной лексики');

    name.value = 'Иван';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
    expect(name.getAttribute('aria-invalid')).toBe('false');
    expect(error.textContent).toBe('');
});
