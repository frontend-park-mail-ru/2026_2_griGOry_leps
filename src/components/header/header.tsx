import { CartLink } from '@/components/cart-link/cart-link';
import { Component } from 'goget-vdom';
import { navigate } from 'goget-router';
import type { SearchButtonColor, User } from '@/lib/api';
import { queryLength } from '@/lib/search';
import { ProfileMenu } from '@/components/profile-menu/profile-menu';
import './header.scss';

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
}

function readSearchQuery(): string | null {
    if (location.pathname !== '/search') return null;
    return new URLSearchParams(location.search).get('q') ?? '';
}

export class Header extends Component<HeaderProps, HeaderState> {
    private lastUrlQuery = readSearchQuery();

    state: HeaderState = {
        searchText: this.lastUrlQuery ?? '',
    };

    componentDidUpdate() {
        const urlQuery = readSearchQuery();
        if (urlQuery === this.lastUrlQuery) return;

        this.lastUrlQuery = urlQuery;
        this.setState({ searchText: urlQuery ?? '' });
    }

    handleSearchInput = (event: Event) => {
        const input = event.currentTarget as HTMLInputElement;
        this.setState({ searchText: input.value });
    };

    handleSearch = (event: Event) => {
        event.preventDefault();

        const { maxQueryLength } = this.props;
        if (maxQueryLength !== null && queryLength(this.state.searchText) > maxQueryLength) return;

        const form = event.currentTarget as HTMLFormElement;
        const q = String(new FormData(form).get('q') ?? '').trim();
        const params = new URLSearchParams({ q });

        navigate(q ? `/search?${params}` : '/search');
    };

    render() {
        const { home, compact, user, maxQueryLength, searchButtonColor } = this.props;
        const tooLong = maxQueryLength !== null && queryLength(this.state.searchText) > maxQueryLength;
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
