import { goToLogin } from 'goget-router';
import type { AdCard } from '@/lib/api';
import { favorites, refreshFavorites, toggleFavorite } from '@/lib/favorites';
import './favorite-button.scss';

interface FavoriteButtonProps {
    card: AdCard;
    compact?: boolean;
    active?: boolean;
}

export function FavoriteButton({ card, compact = false, active = true }: FavoriteButtonProps) {
    const { userId, cards, pending, status } = favorites();
    const selected = cards.has(card.id);
    const retry = status === 'error';
    const label = retry
        ? 'Повторить загрузку избранного'
        : selected ? 'Удалить из избранного' : 'Добавить в избранное';

    function click() {
        if (userId === null) goToLogin();
        else if (retry) void refreshFavorites();
        else void toggleFavorite(card);
    }

    return (
        <button
            type="button"
            class={compact ? 'favorite-button product-card__favorite' : 'favorite-button'}
            aria-label={label}
            aria-pressed={String(selected)}
            title={label}
            disabled={status === 'loading' || pending.has(card.id) || (!retry && !active && !selected)}
            onClick={click}
        >
            <svg
                viewBox="0 0 20 20"
                width="20"
                height="20"
                fill={selected ? 'currentColor' : 'none'}
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M10 16.7 3.9 10.6a3.75 3.75 0 0 1 5.3-5.3l.8.8.8-.8a3.75 3.75 0 0 1 5.3 5.3L10 16.7Z" />
            </svg>
            {!compact && label}
        </button>
    );
}
