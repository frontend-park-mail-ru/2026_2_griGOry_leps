import { Component } from 'goget-vdom';
import { logWarn } from '@/lib/core';
import { loadQrModule } from './qr-loader';
import './qr-share.scss';

export type QrShareKind = 'listing' | 'seller';

export interface QrShareModalProps {
    kind: QrShareKind;
    url: string;
    name: string;
    onClose: () => void;
}

interface QrImage {
    size: number;
    path: string;
    badge: { start: number; side: number };
}

type QrState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; image: QrImage };

interface QrShareModalState {
    qr: QrState;
    korobych: 'loading' | 'ready' | 'failed';
    step: 0 | 1 | 2;
}

const TEXTS: Record<QrShareKind, { title: string; hint: string; label: string }> = {
    listing: {
        title: 'Поделиться объявлением',
        hint: 'и откроется объявление',
        label: 'QR-код со ссылкой на объявление',
    },
    seller: {
        title: 'Поделиться профилем',
        hint: 'и откроется профиль продавца',
        label: 'QR-код со ссылкой на профиль продавца',
    },
};

const PAUSE_MS = 500;
const STEP_MS = 300;
const GAP_MS = 100;
const MODULE_RADIUS = 0.5;
const BADGE_SHARE = 0.24;

function seenKey(kind: QrShareKind): string {
    return `goget:korobych:${kind}`;
}

function wasSeen(kind: QrShareKind): boolean {
    try {
        return localStorage.getItem(seenKey(kind)) === '1';
    } catch {
        return false;
    }
}

function markSeen(kind: QrShareKind) {
    try {
        localStorage.setItem(seenKey(kind), '1');
    } catch {
        return;
    }
}

function prefersReducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function buildQr(url: string): Promise<QrImage> {
    const { encodeQr, qrSvgPath } = await loadQrModule();
    const qr = encodeQr(url, 'H');
    const side = Math.round(qr.size * BADGE_SHARE) | 1;
    const start = (qr.size - side) / 2;
    const path = qrSvgPath(qr, { radius: MODULE_RADIUS, hole: { x: start - 1, y: start - 1, size: side + 2 } });
    return { size: qr.size, path, badge: { start, side } };
}

export const ShareIcon = () => (
    <svg class="share-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" />
    </svg>
);

const CloseIcon = () => (
    <svg class="qr-share__close-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
    </svg>
);

export class QrShareModal extends Component<QrShareModalProps, QrShareModalState> {
    state: QrShareModalState = { qr: { status: 'loading' }, korobych: 'loading', step: 0 };

    autoplay = false;
    started = false;
    mounted = false;
    requestId = 0;
    timers: ReturnType<typeof setTimeout>[] = [];
    dialog: HTMLDialogElement | null = null;
    closeButton: HTMLButtonElement | null = null;
    opener: HTMLElement | null = null;

    componentDidMount() {
        this.mounted = true;
        this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        this.autoplay = !wasSeen(this.props.kind);
        if (this.dialog) {
            if (typeof this.dialog.showModal === 'function') this.dialog.showModal();
            else this.dialog.open = true;
        }
        document.body.classList.add('body--modal-open');
        this.closeButton?.focus();
        void this.loadQr();
    }

    componentWillUnmount() {
        this.mounted = false;
        this.requestId++;
        this.timers.forEach((timer) => clearTimeout(timer));
        this.timers = [];
        if (this.dialog?.open && typeof this.dialog.close === 'function') this.dialog.close();
        document.body.classList.remove('body--modal-open');
        if (this.opener?.isConnected) this.opener.focus();
    }

    loadQr = async () => {
        const id = ++this.requestId;
        this.setState({ qr: { status: 'loading' } });
        try {
            const image = await buildQr(this.props.url);
            if (id !== this.requestId || !this.mounted) return;
            this.setState({ qr: { status: 'ready', image } });
            this.maybeAutoplay();
        } catch (err) {
            if (id !== this.requestId || !this.mounted) return;
            logWarn('Не удалось построить QR-код:', err);
            this.setState({ qr: { status: 'error' } });
        }
    };

    retry = () => {
        this.closeButton?.focus();
        void this.loadQr();
    };

    canShowKorobych(): boolean {
        return this.state.qr.status === 'ready' && this.state.korobych === 'ready';
    }

    maybeAutoplay() {
        if (this.autoplay && this.canShowKorobych()) this.showKorobych();
    }

    showKorobych = () => {
        if (this.started || !this.canShowKorobych()) return;
        this.started = true;

        if (prefersReducedMotion()) {
            this.showHint();
            return;
        }
        this.timers.push(
            setTimeout(() => this.setState({ step: 1 }), PAUSE_MS),
            setTimeout(this.showHint, PAUSE_MS + STEP_MS + GAP_MS),
        );
    };

    showHint = () => {
        markSeen(this.props.kind);
        this.setState({ step: 2 });
    };

    handleKorobychLoad = () => {
        this.setState({ korobych: 'ready' });
        this.maybeAutoplay();
    };

    handleKorobychError = () => {
        this.setState({ korobych: 'failed' });
    };

    handleCancel = (e: Event) => {
        e.preventDefault();
        this.props.onClose();
    };

    handleTabKey = (e: KeyboardEvent) => {
        if (e.key !== 'Tab' || !this.dialog) return;

        const buttons = this.dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        const boundary = e.shiftKey ? first : last;
        if (!boundary || document.activeElement !== boundary) return;

        e.preventDefault();
        (e.shiftKey ? last : first).focus();
    };

    handleOverlayClick = (e: MouseEvent) => {
        if (e.target === e.currentTarget) this.props.onClose();
    };

    setCloseButton = (el: HTMLElement | null) => {
        this.closeButton = el as HTMLButtonElement | null;
    };

    renderCode() {
        const { qr } = this.state;
        const texts = TEXTS[this.props.kind];

        if (qr.status === 'loading') {
            return <div class="qr-share__skeleton" role="status" aria-label="Загружаем код" />;
        }
        if (qr.status === 'error') {
            return (
                <div class="qr-share__error" role="alert">
                    <p class="qr-share__error-text">Не получилось показать код</p>
                    <button type="button" class="qr-share__retry" onClick={this.retry}>Повторить</button>
                </div>
            );
        }

        const { size, path, badge } = qr.image;
        const pad = badge.side * 0.12;
        return (
            <svg class="qr-share__code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={texts.label}>
                <path d={path} />
                <g class="qr-share__badge">
                    <rect class="qr-share__badge-plate" x={badge.start + 0.1} y={badge.start + 0.1} width={badge.side - 0.2} height={badge.side - 0.2} rx={badge.side * 0.18} />
                    <image class="qr-share__badge-logo" href="/img/goget-mono.svg" x={badge.start + pad} y={badge.start + pad} width={badge.side - pad * 2} height={badge.side - pad * 2} />
                </g>
            </svg>
        );
    }

    render() {
        const { kind, name, onClose } = this.props;
        const { qr, korobych, step } = this.state;
        const texts = TEXTS[kind];
        const withKorobych = korobych !== 'failed' && qr.status !== 'error';

        return (
            <dialog
                class="qr-share"
                aria-labelledby="qr-share-title"
                ref={el => { this.dialog = el as HTMLDialogElement | null; }}
                onCancel={this.handleCancel}
                onKeyDown={this.handleTabKey}
                onClick={this.handleOverlayClick}
            >
                <div class="qr-share__dialog">
                    <span class="qr-share__handle" aria-hidden="true" />
                    <h2 class="qr-share__title" id="qr-share-title">{texts.title}</h2>
                    <button type="button" class="qr-share__close" aria-label="Закрыть" ref={this.setCloseButton} onClick={onClose}>
                        <CloseIcon />
                    </button>

                    <div class="qr-share__stage">
                        {step === 2 && (
                            <p class="qr-share__hint" role="status">
                                <span class="qr-share__hint-lead">Наведите камеру на код</span>
                                <span class="qr-share__hint-text">{texts.hint}</span>
                            </p>
                        )}
                        {withKorobych && (
                            <div class={`qr-share__korobych qr-share__korobych--step-${step}`} data-step={String(step)}>
                                <img
                                    class="qr-share__korobych-image"
                                    src="/img/korobych.webp"
                                    alt=""
                                    onLoad={this.handleKorobychLoad}
                                    onError={this.handleKorobychError}
                                />
                            </div>
                        )}
                        <div class="qr-share__card">{this.renderCode()}</div>
                        <p class="qr-share__name">{name}</p>
                        {withKorobych && (
                            <button
                                type="button"
                                class="qr-share__help"
                                disabled={!this.canShowKorobych() || step !== 0}
                                onClick={this.showKorobych}
                            >Как отсканировать?</button>
                        )}
                    </div>
                </div>
            </dialog>
        );
    }
}
