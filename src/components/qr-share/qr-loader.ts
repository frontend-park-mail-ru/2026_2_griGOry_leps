import type { encodeQr, qrSvgPath } from 'goget-qr';

export interface QrModule {
    encodeQr: typeof encodeQr;
    qrSvgPath: typeof qrSvgPath;
}

export const loadQrModule = (): Promise<QrModule> => import('goget-qr');
