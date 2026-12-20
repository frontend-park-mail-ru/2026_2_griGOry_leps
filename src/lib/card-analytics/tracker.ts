import type { CardEventType, CardSource } from '@/lib/api';
import { createCardEventQueue } from './queue';
import { hasMouse } from './session';

const CARD_SELECTOR = '[data-card-source]';
const SOURCES: readonly string[] = ['home', 'category', 'search', 'listing', 'seller', 'favorites'] satisfies CardSource[];
const VISIBLE_RATIO = 0.5;
const IMPRESSION_DELAY_MS = 1000;
const HOVER_DELAY_MS = 300;

type Timer = ReturnType<typeof setTimeout>;

function isSource(value: string | undefined): value is CardSource {
    return value !== undefined && SOURCES.includes(value);
}

function cardsIn(node: Node): HTMLElement[] {
    if (!(node instanceof HTMLElement)) return [];
    const cards = Array.from(node.querySelectorAll<HTMLElement>(CARD_SELECTOR));
    return node.matches(CARD_SELECTOR) ? [node, ...cards] : cards;
}

function cardOf(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element ? target.closest<HTMLElement>(CARD_SELECTOR) : null;
}

export function startCardAnalytics(): () => void {
    const queue = createCardEventQueue();
    const impressionTimers = new Map<HTMLElement, Timer>();
    const hoverTimers = new Map<HTMLElement, Timer>();
    const inView = new Set<HTMLElement>();
    const counted = new WeakSet<HTMLElement>();

    const record = (type: CardEventType, card: HTMLElement) => {
        const id = Number(card.dataset.adId);
        const source = card.dataset.cardSource;
        if (!Number.isInteger(id) || id <= 0 || !isSource(source)) return;
        queue.push({ type, listing_id: id, source, at: new Date().toISOString() });
    };

    const stopImpression = (card: HTMLElement) => {
        clearTimeout(impressionTimers.get(card));
        impressionTimers.delete(card);
    };

    const stopHover = (card: HTMLElement) => {
        clearTimeout(hoverTimers.get(card));
        hoverTimers.delete(card);
    };

    const startImpression = (card: HTMLElement) => {
        if (counted.has(card) || impressionTimers.has(card) || document.visibilityState !== 'visible') return;
        impressionTimers.set(card, setTimeout(() => {
            impressionTimers.delete(card);
            inView.delete(card);
            counted.add(card);
            intersectionObserver?.unobserve(card);
            record('impression', card);
        }, IMPRESSION_DELAY_MS));
    };

    const intersectionObserver = typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const card = entry.target as HTMLElement;
                if (counted.has(card)) return;
                if (entry.isIntersecting && entry.intersectionRatio >= VISIBLE_RATIO) {
                    inView.add(card);
                    startImpression(card);
                } else {
                    inView.delete(card);
                    stopImpression(card);
                }
            });
        }, { threshold: VISIBLE_RATIO })
        : null;

    const track = (card: HTMLElement) => {
        if (card.isConnected && !counted.has(card)) intersectionObserver?.observe(card);
    };

    const forget = (card: HTMLElement) => {
        if (card.isConnected) return;
        stopImpression(card);
        stopHover(card);
        inView.delete(card);
        intersectionObserver?.unobserve(card);
    };

    const retrack = (card: HTMLElement) => {
        stopImpression(card);
        stopHover(card);
        inView.delete(card);
        counted.delete(card);
        intersectionObserver?.unobserve(card);
        track(card);
    };

    const mutationObserver = new MutationObserver((records) => {
        records.forEach((mutation) => {
            if (mutation.type === 'attributes') {
                if (mutation.target instanceof HTMLElement && mutation.target.matches(CARD_SELECTOR)) retrack(mutation.target);
                return;
            }
            mutation.removedNodes.forEach((node) => cardsIn(node).forEach(forget));
            mutation.addedNodes.forEach((node) => cardsIn(node).forEach(track));
        });
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ad-id'] });
    cardsIn(document.body).forEach(track);

    const pauseAndFlush = () => {
        Array.from(impressionTimers.keys()).forEach(stopImpression);
        Array.from(hoverTimers.keys()).forEach(stopHover);
        queue.flush(true);
    };

    const handleVisibility = () => {
        if (document.visibilityState === 'visible') inView.forEach(startImpression);
        else pauseAndFlush();
    };

    const handlePointerOver = (e: Event) => {
        const card = cardOf(e.target);
        const related = (e as MouseEvent).relatedTarget;
        if (!card || (e as PointerEvent).pointerType !== 'mouse' || hoverTimers.has(card)) return;
        if (related instanceof Node && card.contains(related)) return;
        hoverTimers.set(card, setTimeout(() => {
            hoverTimers.delete(card);
            if (card.isConnected) record('hover', card);
        }, HOVER_DELAY_MS));
    };

    const handlePointerOut = (e: Event) => {
        const card = cardOf(e.target);
        const related = (e as MouseEvent).relatedTarget;
        if (!card || (related instanceof Node && card.contains(related))) return;
        stopHover(card);
    };

    const handleClick = (e: MouseEvent) => {
        if (e.type === 'auxclick' && e.button !== 1) return;
        const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
        const card = cardOf(link);
        if (card) record('click', card);
    };

    const trackHover = hasMouse();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', pauseAndFlush);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('auxclick', handleClick, true);
    if (trackHover) {
        document.addEventListener('pointerover', handlePointerOver);
        document.addEventListener('pointerout', handlePointerOut);
    }

    return () => {
        mutationObserver.disconnect();
        intersectionObserver?.disconnect();
        impressionTimers.forEach((timer) => clearTimeout(timer));
        hoverTimers.forEach((timer) => clearTimeout(timer));
        impressionTimers.clear();
        hoverTimers.clear();
        inView.clear();
        queue.dispose();
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('pagehide', pauseAndFlush);
        document.removeEventListener('click', handleClick, true);
        document.removeEventListener('auxclick', handleClick, true);
        if (trackHover) {
            document.removeEventListener('pointerover', handlePointerOver);
            document.removeEventListener('pointerout', handlePointerOut);
        }
    };
}
