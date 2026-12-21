export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface QrCode {
    size: number;
    isDark(x: number, y: number): boolean;
}

export interface QrHole {
    x: number;
    y: number;
    size: number;
}

const ECC_ORDER: QrErrorCorrection[] = ['L', 'M', 'Q', 'H'];
const FORMAT_BITS: Record<QrErrorCorrection, number> = { L: 1, M: 0, Q: 3, H: 2 };

const ECC_CODEWORDS_PER_BLOCK: number[][] = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];

const NUM_ERROR_CORRECTION_BLOCKS: number[][] = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

const PENALTY_N1 = 3;
const PENALTY_N2 = 3;
const PENALTY_N3 = 40;
const PENALTY_N4 = 10;

function bit(value: number, index: number): boolean {
    return ((value >>> index) & 1) !== 0;
}

function rawDataModules(version: number): number {
    let result = (16 * version + 128) * version + 64;
    if (version >= 2) {
        const align = Math.floor(version / 7) + 2;
        result -= (25 * align - 10) * align - 55;
        if (version >= 7) result -= 36;
    }
    return result;
}

function dataCodewords(version: number, ecc: QrErrorCorrection): number {
    const level = ECC_ORDER.indexOf(ecc);
    return Math.floor(rawDataModules(version) / 8)
        - ECC_CODEWORDS_PER_BLOCK[level][version] * NUM_ERROR_CORRECTION_BLOCKS[level][version];
}

function gfMultiply(x: number, y: number): number {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
    }
    return z;
}

function rsDivisor(degree: number): number[] {
    const result: number[] = new Array<number>(degree - 1).fill(0);
    result.push(1);
    let root = 1;
    for (let i = 0; i < degree; i++) {
        for (let j = 0; j < result.length; j++) {
            result[j] = gfMultiply(result[j], root);
            if (j + 1 < result.length) result[j] ^= result[j + 1];
        }
        root = gfMultiply(root, 0x02);
    }
    return result;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
    const result = divisor.map(() => 0);
    for (const byte of data) {
        const factor = byte ^ (result.shift() as number);
        result.push(0);
        divisor.forEach((coefficient, i) => {
            result[i] ^= gfMultiply(coefficient, factor);
        });
    }
    return result;
}

function encodeData(bytes: Uint8Array, version: number, ecc: QrErrorCorrection): number[] {
    const bits: number[] = [];
    const append = (value: number, length: number) => {
        for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    };

    append(0b0100, 4);
    append(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach((byte) => append(byte, 8));

    const capacity = dataCodewords(version, ecc) * 8;
    append(0, Math.min(4, capacity - bits.length));
    append(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) append(pad, 8);

    const codewords: number[] = [];
    for (let i = 0; i < bits.length; i += 8) {
        codewords.push(bits.slice(i, i + 8).reduce((acc, b) => (acc << 1) | b, 0));
    }
    return codewords;
}

function addEccAndInterleave(data: number[], version: number, ecc: QrErrorCorrection): number[] {
    const level = ECC_ORDER.indexOf(ecc);
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[level][version];
    const blockEccLength = ECC_CODEWORDS_PER_BLOCK[level][version];
    const rawCodewords = Math.floor(rawDataModules(version) / 8);
    const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    const shortBlockLength = Math.floor(rawCodewords / numBlocks);
    const divisor = rsDivisor(blockEccLength);

    const blocks: number[][] = [];
    for (let i = 0, k = 0; i < numBlocks; i++) {
        const block = data.slice(k, k + shortBlockLength - blockEccLength + (i < numShortBlocks ? 0 : 1));
        k += block.length;
        const remainder = rsRemainder(block, divisor);
        if (i < numShortBlocks) block.push(0);
        blocks.push(block.concat(remainder));
    }

    const result: number[] = [];
    for (let i = 0; i < blocks[0].length; i++) {
        blocks.forEach((block, j) => {
            if (i !== shortBlockLength - blockEccLength || j >= numShortBlocks) result.push(block[i]);
        });
    }
    return result;
}

function alignmentPositions(version: number, size: number): number[] {
    if (version === 1) return [];
    const count = Math.floor(version / 7) + 2;
    const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
    const result = [6];
    for (let pos = size - 7; result.length < count; pos -= step) result.splice(1, 0, pos);
    return result;
}

function maskBit(mask: number, x: number, y: number): boolean {
    switch (mask) {
        case 0: return (x + y) % 2 === 0;
        case 1: return y % 2 === 0;
        case 2: return x % 3 === 0;
        case 3: return (x + y) % 3 === 0;
        case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
        case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
        case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
        default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
}

class Matrix {
    readonly modules: boolean[][];
    readonly reserved: boolean[][];

    constructor(readonly size: number) {
        this.modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
        this.reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    }

    setFunction(x: number, y: number, dark: boolean) {
        this.modules[y][x] = dark;
        this.reserved[y][x] = true;
    }

    drawFunctionPatterns(version: number) {
        const { size } = this;
        for (let i = 0; i < size; i++) {
            this.setFunction(6, i, i % 2 === 0);
            this.setFunction(i, 6, i % 2 === 0);
        }

        this.drawFinder(3, 3);
        this.drawFinder(size - 4, 3);
        this.drawFinder(3, size - 4);

        const positions = alignmentPositions(version, size);
        const last = positions.length - 1;
        positions.forEach((px, i) => {
            positions.forEach((py, j) => {
                if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
                this.drawAlignment(px, py);
            });
        });

        this.drawFormat('L', 0);
        this.drawVersion(version);
    }

    drawFinder(x: number, y: number) {
        for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
                const xx = x + dx;
                const yy = y + dy;
                if (xx < 0 || yy < 0 || xx >= this.size || yy >= this.size) continue;
                const distance = Math.max(Math.abs(dx), Math.abs(dy));
                this.setFunction(xx, yy, distance !== 2 && distance !== 4);
            }
        }
    }

    drawAlignment(x: number, y: number) {
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                this.setFunction(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }
        }
    }

    drawFormat(ecc: QrErrorCorrection, mask: number) {
        const data = (FORMAT_BITS[ecc] << 3) | mask;
        let remainder = data;
        for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
        const bits = ((data << 10) | remainder) ^ 0x5412;
        const { size } = this;

        for (let i = 0; i <= 5; i++) this.setFunction(8, i, bit(bits, i));
        this.setFunction(8, 7, bit(bits, 6));
        this.setFunction(8, 8, bit(bits, 7));
        this.setFunction(7, 8, bit(bits, 8));
        for (let i = 9; i < 15; i++) this.setFunction(14 - i, 8, bit(bits, i));

        for (let i = 0; i < 8; i++) this.setFunction(size - 1 - i, 8, bit(bits, i));
        for (let i = 8; i < 15; i++) this.setFunction(8, size - 15 + i, bit(bits, i));
        this.setFunction(8, size - 8, true);
    }

    drawVersion(version: number) {
        if (version < 7) return;
        let remainder = version;
        for (let i = 0; i < 12; i++) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
        const bits = (version << 12) | remainder;
        for (let i = 0; i < 18; i++) {
            const dark = bit(bits, i);
            const a = this.size - 11 + (i % 3);
            const b = Math.floor(i / 3);
            this.setFunction(a, b, dark);
            this.setFunction(b, a, dark);
        }
    }

    drawCodewords(codewords: number[]) {
        const { size } = this;
        let i = 0;
        for (let right = size - 1; right >= 1; right -= 2) {
            if (right === 6) right = 5;
            for (let vertical = 0; vertical < size; vertical++) {
                for (let j = 0; j < 2; j++) {
                    const x = right - j;
                    const upward = ((right + 1) & 2) === 0;
                    const y = upward ? size - 1 - vertical : vertical;
                    if (!this.reserved[y][x] && i < codewords.length * 8) {
                        this.modules[y][x] = bit(codewords[i >>> 3], 7 - (i & 7));
                        i++;
                    }
                }
            }
        }
    }

    applyMask(mask: number) {
        for (let y = 0; y < this.size; y++) {
            for (let x = 0; x < this.size; x++) {
                if (!this.reserved[y][x] && maskBit(mask, x, y)) this.modules[y][x] = !this.modules[y][x];
            }
        }
    }

    penalty(): number {
        const { size, modules } = this;
        let result = 0;

        const addHistory = (length: number, history: number[]) => {
            history.pop();
            history.unshift(history[0] === 0 ? length + size : length);
        };
        const countPatterns = (history: number[]) => {
            const n = history[1];
            const core = n > 0 && history[2] === n && history[3] === n * 3 && history[4] === n && history[5] === n;
            return (core && history[0] >= n * 4 && history[6] >= n ? 1 : 0)
                + (core && history[6] >= n * 4 && history[0] >= n ? 1 : 0);
        };
        const scanLine = (get: (i: number) => boolean) => {
            let runColor = false;
            let runLength = 0;
            const history = [0, 0, 0, 0, 0, 0, 0];
            let score = 0;
            for (let i = 0; i < size; i++) {
                if (get(i) === runColor) {
                    runLength++;
                    if (runLength === 5) score += PENALTY_N1;
                    else if (runLength > 5) score++;
                } else {
                    addHistory(runLength, history);
                    if (!runColor) score += countPatterns(history) * PENALTY_N3;
                    runColor = get(i);
                    runLength = 1;
                }
            }
            if (runColor) {
                addHistory(runLength, history);
                runLength = 0;
            }
            addHistory(runLength + size, history);
            return score + countPatterns(history) * PENALTY_N3;
        };

        for (let y = 0; y < size; y++) result += scanLine((x) => modules[y][x]);
        for (let x = 0; x < size; x++) result += scanLine((y) => modules[y][x]);

        for (let y = 0; y < size - 1; y++) {
            for (let x = 0; x < size - 1; x++) {
                const color = modules[y][x];
                if (color === modules[y][x + 1] && color === modules[y + 1][x] && color === modules[y + 1][x + 1]) {
                    result += PENALTY_N2;
                }
            }
        }

        const dark = modules.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
        const total = size * size;
        result += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * PENALTY_N4;
        return result;
    }
}

export function encodeQr(text: string, ecc: QrErrorCorrection = 'M', mask?: number): QrCode {
    if (mask !== undefined && !(Number.isInteger(mask) && mask >= 0 && mask <= 7)) throw new RangeError('Mask must be 0–7');
    const bytes = new TextEncoder().encode(text);

    let version = 1;
    for (; version <= 40; version++) {
        const needed = 4 + (version < 10 ? 8 : 16) + bytes.length * 8;
        if ((version < 10 ? bytes.length <= 0xff : bytes.length <= 0xffff) && needed <= dataCodewords(version, ecc) * 8) break;
    }
    if (version > 40) throw new RangeError('Text is too long for a QR code');

    const size = version * 4 + 17;
    const matrix = new Matrix(size);
    matrix.drawFunctionPatterns(version);
    matrix.drawCodewords(addEccAndInterleave(encodeData(bytes, version, ecc), version, ecc));

    let bestMask = mask ?? 0;
    let bestPenalty = Infinity;
    for (let candidate = 0; mask === undefined && candidate < 8; candidate++) {
        matrix.applyMask(candidate);
        matrix.drawFormat(ecc, candidate);
        const score = matrix.penalty();
        if (score < bestPenalty) {
            bestMask = candidate;
            bestPenalty = score;
        }
        matrix.applyMask(candidate);
    }
    matrix.applyMask(bestMask);
    matrix.drawFormat(ecc, bestMask);

    const { modules } = matrix;
    return {
        size,
        isDark: (x, y) => x >= 0 && y >= 0 && x < size && y < size && modules[y][x],
    };
}

export interface QrSvgOptions {
    margin?: number;
    hole?: QrHole;
    radius?: number;
}

function num(value: number): number {
    return Number(value.toFixed(3));
}

export function qrSvgPath(qr: QrCode, { margin = 0, hole, radius = 0 }: QrSvgOptions = {}): string {
    const inHole = (x: number, y: number) =>
        !!hole && x >= hole.x && x < hole.x + hole.size && y >= hole.y && y < hole.y + hole.size;
    const dark = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < qr.size && y < qr.size && qr.isDark(x, y) && !inHole(x, y);

    const parts: string[] = [];
    for (let y = 0; y < qr.size; y++) {
        for (let x = 0; x < qr.size; x++) {
            if (!dark(x, y)) continue;
            const left = dark(x - 1, y);
            const right = dark(x + 1, y);
            const up = dark(x, y - 1);
            const down = dark(x, y + 1);
            const tl = !left && !up ? radius : 0;
            const tr = !right && !up ? radius : 0;
            const br = !right && !down ? radius : 0;
            const bl = !left && !down ? radius : 0;
            const px = x + margin;
            const py = y + margin;

            if (tl + tr + br + bl === 0) {
                parts.push(`M${px} ${py}h1v1h-1z`);
                continue;
            }

            const arc = (r: number, dx: number, dy: number) => (r ? `a${r} ${r} 0 0 1 ${dx} ${dy}` : '');
            parts.push(
                `M${num(px + tl)} ${py}h${num(1 - tl - tr)}${arc(tr, tr, tr)}`
                + `v${num(1 - tr - br)}${arc(br, -br, br)}`
                + `h${num(-(1 - br - bl))}${arc(bl, -bl, -bl)}`
                + `v${num(-(1 - bl - tl))}${arc(tl, tl, -tl)}z`,
            );
        }
    }
    return parts.join('');
}
