import { describe, it, expect } from 'vitest';
import { encodeQr, qrSvgPath, type QrCode } from './index';
import { fixtures } from './fixtures.test-data';

function rows(qr: QrCode): string[] {
    return Array.from({ length: qr.size }, (_, y) =>
        Array.from({ length: qr.size }, (_, x) => (qr.isDark(x, y) ? '1' : '0')).join(''));
}

describe('encodeQr', () => {
    it.each(fixtures.map((f) => [f.ecc, f.text.slice(0, 40), f] as const))(
        'с той же маской совпадает с эталоном qrencode (%s, %s)',
        (_ecc, _label, fixture) => {
            const qr = encodeQr(fixture.text, fixture.ecc as 'L' | 'M' | 'Q' | 'H', fixture.mask);

            expect(qr.size).toBe(fixture.rows.length);
            expect(rows(qr)).toEqual(fixture.rows);
        },
    );

    it('по умолчанию использует уровень M', () => {
        const fixture = fixtures.find((f) => f.ecc === 'M' && f.text.startsWith('https'))!;

        expect(rows(encodeQr(fixture.text, undefined, fixture.mask))).toEqual(fixture.rows);
    });

    it('без явной маски выбирает одну из восьми, остальное не меняется', () => {
        const fixture = fixtures.find((f) => f.ecc === 'H' && f.text === 'A')!;
        const auto = encodeQr(fixture.text, 'H');
        const forced = Array.from({ length: 8 }, (_, mask) => rows(encodeQr(fixture.text, 'H', mask)));

        expect(forced).toContainEqual(rows(auto));
        expect(new Set(forced.map((r) => r.join())).size).toBe(8);
    });

    it('отвергает маску вне 0–7', () => {
        expect(() => encodeQr('A', 'H', 8)).toThrow(RangeError);
        expect(() => encodeQr('A', 'H', -1)).toThrow(RangeError);
        expect(() => encodeQr('A', 'H', 1.5)).toThrow(RangeError);
    });

    it('выбирает самую маленькую версию, в которую влезает текст', () => {
        expect(encodeQr('', 'L').size).toBe(21);
        expect(encodeQr('a'.repeat(17), 'L').size).toBe(21);
        expect(encodeQr('a'.repeat(18), 'L').size).toBe(25);
    });

    it('кодирует до 2953 байт на уровне L и отказывает на большем', () => {
        expect(encodeQr('a'.repeat(2953), 'L').size).toBe(177);
        expect(() => encodeQr('a'.repeat(2954), 'L')).toThrow(RangeError);
        expect(() => encodeQr('a'.repeat(1274), 'H')).toThrow(RangeError);
    });

    it('считает байты UTF-8, а не символы', () => {
        expect(encodeQr('ж'.repeat(8), 'L').size).toBe(21);
        expect(encodeQr('ж'.repeat(9), 'L').size).toBe(25);
    });

    it('за пределами матрицы модули светлые', () => {
        const qr = encodeQr('A', 'H');

        expect(qr.isDark(-1, 0)).toBe(false);
        expect(qr.isDark(0, qr.size)).toBe(false);
    });

});

describe('qrSvgPath', () => {
    it('рисует каждый тёмный модуль квадратом 1×1, светлые пропускает', () => {
        const qr: QrCode = { size: 2, isDark: (x, y) => x === y };

        expect(qrSvgPath(qr)).toBe('M0 0h1v1h-1zM1 1h1v1h-1z');
    });

    it('сдвигает модули на отступ', () => {
        const qr: QrCode = { size: 1, isDark: () => true };

        expect(qrSvgPath(qr, { margin: 4 })).toBe('M4 4h1v1h-1z');
    });

    it('может оставить пустой область в центре под логотип', () => {
        const qr: QrCode = { size: 3, isDark: () => true };
        const path = qrSvgPath(qr, { hole: { x: 1, y: 1, size: 1 } });

        expect(path).not.toContain('M1 1h1');
        expect(path.match(/M/g)).toHaveLength(8);
    });

    it('скругляет все углы одиночного модуля', () => {
        const qr: QrCode = { size: 1, isDark: () => true };

        expect(qrSvgPath(qr, { radius: 0.25 })).toBe(
            'M0.25 0h0.5a0.25 0.25 0 0 1 0.25 0.25v0.5a0.25 0.25 0 0 1 -0.25 0.25'
            + 'h-0.5a0.25 0.25 0 0 1 -0.25 -0.25v-0.5a0.25 0.25 0 0 1 0.25 -0.25z',
        );
    });

    it('не скругляет углы, которыми модули соприкасаются', () => {
        const qr: QrCode = { size: 2, isDark: (_x, y) => y === 0 };

        expect(qrSvgPath(qr, { radius: 0.25 })).toBe(
            'M0.25 0h0.75v1h-0.75a0.25 0.25 0 0 1 -0.25 -0.25v-0.5a0.25 0.25 0 0 1 0.25 -0.25z'
            + 'M1 0h0.75a0.25 0.25 0 0 1 0.25 0.25v0.5a0.25 0.25 0 0 1 -0.25 0.25h-0.75v-1z',
        );
    });

    it('модули у пустого центра скругляются, как у края', () => {
        const qr: QrCode = { size: 2, isDark: () => true };
        const path = qrSvgPath(qr, { radius: 0.5, hole: { x: 1, y: 1, size: 1 } });

        expect(path).toContain('M1 0h0.5a0.5 0.5 0 0 1 0.5 0.5v0a0.5 0.5 0 0 1 -0.5 0.5h-0.5v-1z');
    });
});
