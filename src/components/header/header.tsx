import { CartLink } from '@/components/cart-link/cart-link';
import { Component } from 'goget-vdom';
import { navigate } from 'goget-router';
import { getSearchSuggestions, type SearchButtonColor, type User } from '@/lib/api';
import { queryLength } from '@/lib/search';
import { ProfileMenu } from '@/components/profile-menu/profile-menu';
import './header.scss';
import { debounce } from 'goget-debounce';

export interface HeaderProps {
    home?: boolean;
    compact?: boolean;
    user: User | null;
    cartCount: number;
    onLogout: () => Promise<void>;
    maxQueryLength: number | null;
    searchButtonColor: SearchButtonColor;
}

export interface HeaderState {
    searchText: string;
    suggestions: string[];
}

function readSearchQuery(): string | null {
    if (location.pathname !== '/search') return null;
    return new URLSearchParams(location.search).get('q') ?? '';
}

export class Header extends Component<HeaderProps, HeaderState> {
    private lastUrlQuery = readSearchQuery();
    private suggestionVersion = 0;

    state: HeaderState = {
        searchText: this.lastUrlQuery ?? '',
        suggestions: [],
    };

    private cancelSuggestions() {
        this.scheduleSuggestions.cancel();
        this.suggestionVersion++;
    }

    componentDidUpdate() {
        const urlQuery = readSearchQuery();
        if (urlQuery === this.lastUrlQuery) return;

        this.lastUrlQuery = urlQuery;
        this.cancelSuggestions();
        this.setState({ searchText: urlQuery ?? '', suggestions: [] });
    }

    componentDidMount() {
        document.addEventListener('pointerdown', this.handleOutsideSearch);
        document.addEventListener('focusin', this.handleOutsideSearch);
    }

    componentWillUnmount() {
        document.removeEventListener('pointerdown', this.handleOutsideSearch);
        document.removeEventListener('focusin', this.handleOutsideSearch);
        this.cancelSuggestions();
    }

    private closeSuggestions() {
        this.cancelSuggestions();
        if (this.state.suggestions.length > 0) {
            this.setState({ suggestions: [] });
        }
    }

    private handleOutsideSearch = (event: Event) => {
        const target = event.target;
        if (target instanceof Element && target.closest('.header__search')) return;
        this.closeSuggestions();
    };

    private handleSearchKeys = (event: KeyboardEvent) => {
        const form = event.currentTarget as HTMLFormElement;
        const input = form.querySelector<HTMLInputElement>('input[name="q"]');
        if (!input || event.isComposing) return;

        if (event.key === 'Escape') {
            const list = form.querySelector('.search__suggestions');
            this.closeSuggestions();
            if (!list) return;

            event.preventDefault();
            input.focus();
            return;
        }

        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

        const buttons = Array.from(
            form.querySelectorAll<HTMLButtonElement>('.search__suggestion'),
        );
        if (buttons.length === 0) return;

        const current = buttons.findIndex(button => button === event.target);
        if (current === -1 && event.target !== input) return;

        event.preventDefault();
        if (event.key === 'ArrowDown') {
            buttons[(current + 1) % buttons.length].focus();
        } else {
            const previous = current <= 0 ? buttons.length - 1 : current - 1;
            buttons[previous].focus();
        }
    };

    handleSearchInput = (event: Event) => {
        const text = (event.currentTarget as HTMLInputElement).value;
        const query = text.trim();

        this.cancelSuggestions();
        this.setState({ searchText: text, suggestions: [] });

        const length = queryLength(query);
        const { maxQueryLength } = this.props;
        if (length < 3 || length > 200) return;
        if (maxQueryLength !== null && length > maxQueryLength) return;

        this.scheduleSuggestions(query, this.suggestionVersion);
    };

    private scheduleSuggestions = debounce(async (query: string, version: number) => {
        try {
            const suggestions = await getSearchSuggestions(query);
            if (version === this.suggestionVersion) {
                this.setState({ suggestions });
            }
        } catch {
            // При ошибке подсказок остаётся доступен обычный поиск.
        }
    }, 250);

    private openSearch(text: string) {
        const q = text.trim();
        this.cancelSuggestions();
        this.setState({ searchText: q, suggestions: [] });

        const { maxQueryLength } = this.props;
        if (maxQueryLength !== null && queryLength(q) > maxQueryLength) return;

        const params = new URLSearchParams({ q });
        navigate(q ? `/search?${params}` : '/search');
    }

    handleSearch = (event: Event) => {
        event.preventDefault();
        const form = event.currentTarget as HTMLFormElement;
        this.openSearch(String(new FormData(form).get('q') ?? ''));
    };

    render() {
        const { home, compact, user, maxQueryLength, searchButtonColor } = this.props;
        const tooLong = maxQueryLength !== null && queryLength(this.state.searchText) > maxQueryLength;
        const suggestions = this.state.suggestions.filter(
            title => maxQueryLength === null || queryLength(title) <= maxQueryLength,
        );
        const searchButtonClass = searchButtonColor === 'orange' ? 'search__btn search__btn--orange' : 'search__btn';

        const headerClass = home ? 'header header--home' : compact ? 'header header--compact' : 'header';

        return (
            <header class={headerClass}>
                <div class="header__inner">
                    <a href="/" data-link class="header__logo" aria-label="GoGet — на главную">
                        <img class="header__brand" src="/img/goget.svg" alt="GoGet" />
                    </a>

                    <a href="/categories" data-link class="header__category">
                        Все категории
                    </a>

                    <button type="button" class="header__city" disabled>
                        <img src="/img/pin.svg" alt="" class="header__icon" aria-hidden="true" />
                        <span>Москва</span>
                        <img src="/img/chevron-down.svg" alt="" class="header__chevron" aria-hidden="true" />
                    </button>

                    <form
                        class="header__search search"
                        role="search"
                        action="/search"
                        method="get"
                        onSubmit={this.handleSearch}
                        onKeyDown={this.handleSearchKeys}
                    >
                        <input
                            type="search"
                            name="q"
                            placeholder={compact ? 'Поиск' : 'Поиск по объявлениям'}
                            aria-label="Поиск по объявлениям"
                            aria-invalid={tooLong ? 'true' : undefined}
                            aria-describedby={tooLong ? 'header-search-error' : undefined}
                            autocomplete="off"
                            class="search__input"
                            value={this.state.searchText}
                            onInput={this.handleSearchInput}
                        />
                        <button type="submit" class={searchButtonClass} aria-label="Найти">
                            <img
                                src="/img/search_icon.svg"
                                alt=""
                                class="search__icon"
                                aria-hidden="true"
                            />
                        </button>
                        {!tooLong && suggestions.length > 0 && (
                            <ul class="search__suggestions" aria-label="Подсказки поиска">
                                {suggestions.map(title => (
                                    <li key={title}>
                                        <button
                                            type="button"
                                            class="search__suggestion"
                                            onClick={() => this.openSearch(title)}
                                        >
                                            {title}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}

                        {tooLong && (
                            <p class="search__error" id="header-search-error" role="alert">
                                {`Сократите запрос до ${maxQueryLength} символов`}
                            </p>
                        )}
                    </form>

                    {user
                        ? (
                            <>
                                <CartLink count={this.props.cartCount} />
                                <a href="/listing/new" data-link class="header__post">Разместить объявление</a>
                                <ProfileMenu key={user.id} user={user} onLogout={this.props.onLogout} clientNavigation />
                            </>
                        ) : (
                            <>
                                {this.props.home && <span class="header__guest-cart"><CartLink count={0} /></span>}
                                <a href="/register" data-link class="header__signup">Зарегистрироваться</a>
                                <a href="/login" data-link class="header__login">Войти</a>
                            </>
                        )}
                </div>
            </header>
        );
    }
}
