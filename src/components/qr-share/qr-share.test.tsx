import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from 'goget-vdom';
import * as goGetQr from 'goget-qr';
import { QrShareModal, type QrShareKind } from './qr-share';
import { loadQrModule, type QrModule } from './qr-loader';

vi.mock('./qr-loader', () => ({ loadQrModule: vi.fn() }));

const loader = vi.mocked(loadQrModule);
const encodeQr = vi.fn(goGetQr.encodeQr);
const realModule: QrModule = { encodeQr, qrSvgPath: goGetQr.qrSvgPath };

let root: HTMLElement;
let onClose: ReturnType<typeof vi.fn>;
let reducedMotion: boolean;

function open(kind: QrShareKind = 'listing') {
    render(root, (
        <QrShareModal
            kind={kind}
            url={kind === 'listing' ? 'https://goget.pw/listing/234' : 'https://goget.pw/seller/7'}
            name={kind === 'listing' ? 'Велосипед Stels Navigator 500' : 'Анна'}
            onClose={onClose}
        />
    ));
}

async function settle() {
    for (let i = 0; i < 5; i++) await Promise.resolve();
}

async function korobychLoaded() {
    root.querySelector('.qr-share__korobych img')!.dispatchEvent(new Event('load'));
    await Promise.resolve();
}

const step = () => root.querySelector<HTMLElement>('.qr-share__korobych')?.dataset.step;
const hint = () => root.querySelector('.qr-share__hint');
const helpButton = () => [...root.querySelectorAll('button')].find((b) => b.textContent === 'Как отсканировать?');

beforeEach(() => {
    vi.useFakeTimers();
    encodeQr.mockClear();
    loader.mockReset();
    loader.mockResolvedValue(realModule);
    localStorage.clear();
    reducedMotion = false;
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: reducedMotion })));
    onClose = vi.fn();
    root = document.createElement('div');
    document.body.replaceChildren(root);
});

afterEach(() => {
    render(root, null);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('QrShareModal', () => {
    it('показывает заголовок, название и QR со ссылкой на объявление', async () => {
        open();
        await settle();

        expect(root.querySelector('dialog')?.getAttribute('aria-labelledby')).toBe('qr-share-title');
        expect(root.querySelector('#qr-share-title')?.textContent).toBe('Поделиться объявлением');
        expect(root.querySelector('.qr-share__name')?.textContent).toBe('Велосипед Stels Navigator 500');
        expect(root.querySelector('.qr-share__code')?.getAttribute('aria-label')).toBe('QR-код со ссылкой на объявление');
        expect(root.querySelector('.qr-share__code path')?.getAttribute('d')).toMatch(/^M/);
        expect(root.querySelector('.qr-share__badge image')?.getAttribute('href')).toBe('/img/goget-mono.svg');
        expect(encodeQr).toHaveBeenCalledWith('https://goget.pw/listing/234', 'H');
    });

    it('для профиля показывает тексты профиля и ссылку на продавца', async () => {
        open('seller');
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(1200);

        expect(root.querySelector('#qr-share-title')?.textContent).toBe('Поделиться профилем');
        expect(root.querySelector('.qr-share__code')?.getAttribute('aria-label')).toBe('QR-код со ссылкой на профиль продавца');
        expect(hint()?.textContent).toContain('и откроется профиль продавца');
        expect(encodeQr).toHaveBeenCalledWith('https://goget.pw/seller/7', 'H');
    });

    it('в первый раз Коробыч выезжает сам: пауза 500 мс, два шага по 300 мс через 100 мс', async () => {
        open();
        await settle();
        await korobychLoaded();

        expect(step()).toBe('0');
        await vi.advanceTimersByTimeAsync(499);
        expect(step()).toBe('0');
        await vi.advanceTimersByTimeAsync(1);
        expect(step()).toBe('1');
        expect(hint()).toBeNull();
        await vi.advanceTimersByTimeAsync(399);
        expect(step()).toBe('1');
        await vi.advanceTimersByTimeAsync(1);
        expect(step()).toBe('2');
        expect(hint()?.getAttribute('role')).toBe('status');
        expect(hint()?.textContent).toContain('Наведите камеру на код');
        expect(hint()?.textContent).toContain('и откроется объявление');
        expect(localStorage.getItem('goget:korobych:listing')).toBe('1');
    });

    it('в следующий раз Коробыч не выезжает сам, но выезжает по кнопке', async () => {
        localStorage.setItem('goget:korobych:listing', '1');
        open();
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(2000);

        expect(step()).toBe('0');
        expect(hint()).toBeNull();

        helpButton()!.click();
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(900);

        expect(step()).toBe('2');
        expect(hint()).not.toBeNull();
    });

    it('отметка «первый раз» у объявления и профиля своя', async () => {
        localStorage.setItem('goget:korobych:listing', '1');
        open('seller');
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(900);

        expect(step()).toBe('2');
        expect(localStorage.getItem('goget:korobych:seller')).toBe('1');
    });

    it('Коробыч ждёт, пока загрузится его картинка', async () => {
        open();
        await settle();
        await vi.advanceTimersByTimeAsync(2000);

        expect(step()).toBe('0');

        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(900);
        expect(step()).toBe('2');
    });

    it('если картинка Коробыча не загрузилась, его нет, а код показан', async () => {
        open();
        await settle();
        root.querySelector('.qr-share__korobych img')!.dispatchEvent(new Event('error'));
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(2000);

        expect(root.querySelector('.qr-share__korobych')).toBeNull();
        expect(helpButton()).toBeUndefined();
        expect(root.querySelector('.qr-share__code')).not.toBeNull();
        expect(localStorage.getItem('goget:korobych:listing')).toBeNull();
    });

    it('при отключённых анимациях сразу показывает Коробыча с подсказкой', async () => {
        reducedMotion = true;
        open();
        await settle();
        await korobychLoaded();

        expect(step()).toBe('2');
        expect(hint()).not.toBeNull();
    });

    it('пока код грузится, показывает загрузку и не показывает Коробыча', async () => {
        let release = () => {};
        loader.mockReturnValue(new Promise((resolve) => { release = () => resolve(realModule); }));
        open();
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(2000);

        expect(root.querySelector('.qr-share__card [role="status"]')?.getAttribute('aria-label')).toBe('Загружаем код');
        expect(root.querySelector('.qr-share__code')).toBeNull();
        expect(step()).toBe('0');
        expect(helpButton()?.disabled).toBe(true);
        expect(localStorage.getItem('goget:korobych:listing')).toBeNull();

        release();
        await settle();
        await vi.advanceTimersByTimeAsync(900);
        expect(step()).toBe('2');
    });

    it('если код не загрузился, сообщает об ошибке, прячет Коробыча и даёт повторить', async () => {
        loader.mockRejectedValueOnce(new Error('chunk failed'));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        open();
        await settle();
        await vi.advanceTimersByTimeAsync(2000);

        expect(root.querySelector('.qr-share__card [role="alert"]')?.textContent).toContain('Не получилось показать код');
        expect(root.querySelector('.qr-share__korobych')).toBeNull();
        expect(helpButton()).toBeUndefined();
        expect(localStorage.getItem('goget:korobych:listing')).toBeNull();

        [...root.querySelectorAll('button')].find((b) => b.textContent === 'Повторить')!.click();
        await settle();

        expect(root.querySelector('.qr-share__code')).not.toBeNull();
    });

    it('без localStorage Коробыч выезжает и окно работает', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
        open();
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(900);

        expect(step()).toBe('2');
    });

    it('фокус на крестике, крестик, Esc и клик по затемнению закрывают окно', async () => {
        open();
        await settle();
        const close = root.querySelector<HTMLButtonElement>('.qr-share__close')!;

        expect(document.activeElement).toBe(close);
        expect(close.getAttribute('aria-label')).toBe('Закрыть');
        expect(document.body.classList.contains('body--modal-open')).toBe(true);

        root.querySelector<HTMLElement>('.qr-share__dialog')!.click();
        expect(onClose).not.toHaveBeenCalled();

        close.click();
        const dialog = root.querySelector('dialog')!;
        const cancel = new Event('cancel', { cancelable: true });
        expect(dialog.open).toBe(true);
        dialog.dispatchEvent(cancel);
        expect(cancel.defaultPrevented).toBe(true);
        root.querySelector<HTMLElement>('.qr-share')!.click();
        expect(onClose).toHaveBeenCalledTimes(3);

        render(root, null);
        expect(document.body.classList.contains('body--modal-open')).toBe(false);
    });

    it('зацикливает Tab и Shift+Tab между доступными кнопками окна', async () => {
        open();
        await settle();
        await korobychLoaded();
        const close = root.querySelector<HTMLButtonElement>('.qr-share__close')!;
        const help = helpButton()!;

        close.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Tab', shiftKey: true, bubbles: true, cancelable: true,
        }));
        expect(document.activeElement).toBe(help);

        help.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Tab', bubbles: true, cancelable: true,
        }));
        expect(document.activeElement).toBe(close);
    });

    it('если закрыть окно до подсказки, Коробыч не считается показанным', async () => {
        open();
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(899);

        expect(localStorage.getItem('goget:korobych:listing')).toBeNull();
        render(root, null);
        await vi.advanceTimersByTimeAsync(2000);

        expect(localStorage.getItem('goget:korobych:listing')).toBeNull();
    });

    it('закрытие во время анимации не оставляет таймеров', async () => {
        open();
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(600);
        render(root, null);

        expect(vi.getTimerCount()).toBe(0);
    });

    it('после показа Коробыча кнопка «Как отсканировать?» неактивна', async () => {
        open();
        await settle();
        await korobychLoaded();
        await vi.advanceTimersByTimeAsync(900);

        expect(helpButton()?.disabled).toBe(true);
    });

    it('после закрытия возвращает фокус туда, откуда окно открыли', async () => {
        const opener = document.createElement('button');
        document.body.appendChild(opener);
        opener.focus();
        open();
        await settle();

        render(root, null);

        expect(document.activeElement).toBe(opener);
    });

    it('после «Повторить» фокус остаётся в окне на крестике', async () => {
        loader.mockRejectedValueOnce(new Error('chunk failed'));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        open();
        await settle();
        const retry = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Повторить')!;
        retry.focus();

        retry.click();
        await settle();

        expect(document.activeElement).toBe(root.querySelector('.qr-share__close'));
    });
});
