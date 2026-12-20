# goget-qr

Encode text into a QR code (byte mode, UTF-8, versions 1–40, error correction L/M/Q/H) and draw it as an SVG path.

```sh
npm install goget-qr
```

```ts
import { encodeQr, qrSvgPath } from 'goget-qr';

const qr = encodeQr('https://example.com/listing/42', 'H');
const svg = `<svg viewBox="0 0 ${qr.size} ${qr.size}"><path d="${qrSvgPath(qr)}"/></svg>`;
```

Options of `qrSvgPath`: `margin` shifts the modules, `radius` (0–0.5) rounds the outer corners of dark areas, `hole` leaves a square free for a logo.

```ts
const d = qrSvgPath(qr, { margin: 4, radius: 0.5, hole: { x: 12, y: 12, size: 9 } });
```

`encodeQr` throws `RangeError` when the text does not fit into version 40. Pass `mask` (0–7) as the third argument to fix the mask instead of choosing it by the penalty rules.
