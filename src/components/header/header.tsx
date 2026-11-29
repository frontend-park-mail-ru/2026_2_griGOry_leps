import { CartLink } from '@/components/cart-link/cart-link';
import { Component } from 'goget-vdom';
import { navigate } from 'goget-router';
import type { SearchButtonColor, User } from '@/lib/api';
import { queryLength } from '@/lib/search';
import { UserAvatar } from '@/components/user-avatar/user-avatar';
import './header.scss';

export interface HeaderProps {
    home?: boolean;
    user: User | null;
    cartCount: number;
    onLogout: () => Promise<void>;
    maxQueryLength: number | null;
    searchButtonColor: SearchButtonColor;
}

export interface HeaderState {
    menuOpen: boolean;
    loggingOut: boolean;
    logoutError: string;
    searchText: string;
}

function readSearchQuery(): string | null {
    if (location.pathname !== '/search') return null;
    return new URLSearchParams(location.search).get('q') ?? '';
}

export class Header extends Component<HeaderProps, HeaderState> {
    private lastUrlQuery = readSearchQuery();

    state: HeaderState = {
        menuOpen: false,
        loggingOut: false,
        logoutError: '',
        searchText: this.lastUrlQuery ?? '',
    };
    userMenu: HTMLElement | null = null;

    componentDidMount() {
        document.addEventListener('click', this.handleDocumentClick);
    }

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

    componentWillUnmount() {
        document.removeEventListener('click', this.handleDocumentClick);
    }

    // клик мимо меню закрывает его
    handleDocumentClick = (e: MouseEvent) => {
        if (this.state.menuOpen && !this.userMenu?.contains(e.target as Node)) {
            this.setState({ menuOpen: false });
        }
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

    toggleMenu = () => {
        this.setState({ menuOpen: !this.state.menuOpen, logoutError: '' });
    };

    handleLogout = async () => {
        this.setState({ loggingOut: true, logoutError: '' });
        try {
            await this.props.onLogout();
            this.setState({ menuOpen: false, loggingOut: false });
        } catch {
            this.setState({ loggingOut: false, logoutError: 'Не удалось выйти. Попробуйте ещё раз' });
        }
    };

    renderUser(user: User) {
        const userName = user.first_name || user.email || '';
        const { menuOpen, loggingOut, logoutError } = this.state;

        return (
            <>
                <CartLink count={this.props.cartCount} />
                <a href="/listing/new" data-link class="header__post">Разместить объявление</a>
                <div
                    class={menuOpen ? 'header__user header__user--open' : 'header__user'}
                    ref={(el) => { this.userMenu = el; }}
                >
                    <button
                        type="button"
                        class="header__user-toggle"
                        aria-label={userName}
                        aria-haspopup="true"
                        aria-expanded={String(menuOpen)}
                        onClick={this.toggleMenu}
                    >
                        <UserAvatar user={user} class="header__avatar" />
                        <img src="/img/chevron-down.svg" alt="" class="header__chevron" aria-hidden="true" />
                    </button>
                    <div class="header__menu">
                        <span class="header__menu-name">{userName}</span>
                        <a
                            href="/favorites"
                            data-link
                            class="header__menu-item"
                            onClick={() => this.setState({ menuOpen: false })}
                        >
                            Избранное
                        </a>
                        <a
                            href="/profile/listings"
                            data-link
                            class="header__menu-item"
                            onClick={() => this.setState({ menuOpen: false })}
                        >Мои объявления</a>
                        <a
                            href="/profile/edit"
                            data-link
                            class="header__menu-item"
                            onClick={() => this.setState({ menuOpen: false })}
                        >Настройки профиля</a>
                        <button
                            type="button"
                            class="header__menu-item"
                            disabled={loggingOut}
                            onClick={this.handleLogout}
                        >Выйти</button>
                        {logoutError && <span class="header__menu-error" role="alert">{logoutError}</span>}
                    </div>
                </div>
            </>
        );
    }

    render() {
        const { user, maxQueryLength, searchButtonColor } = this.props;
        const tooLong = maxQueryLength !== null && queryLength(this.state.searchText) > maxQueryLength;
        const searchButtonClass = searchButtonColor === 'orange' ? 'search__btn search__btn--orange' : 'search__btn';

        return (
            <header class={this.props.home ? 'header header--home' : 'header'}>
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
                            placeholder="Поиск по объявлениям"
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
                        ? this.renderUser(user)
                        : (
                            <>
                                {this.props.home && <span class="header__guest-cart"><CartLink count={0} /></span>}
                                <a href="/register" data-link class="header__signup">Зарегистрироваться</a>
                                <a href="/login" data-link class="header__login">Войти</a>
                            </>
                        )}
                </div>
                {this.props.home && <nav class="header__filters" aria-label="Быстрые фильтры">
                    <a class="header__filter" href="/search?filters=open" data-link>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                            <path d="M2 7h20M2 17h20" /><circle cx="8" cy="7" r="3" fill="currentColor" /><circle cx="16" cy="17" r="3" fill="currentColor" />
                        </svg>
                        Фильтры
                    </a>
                    <a class="header__filter" href="/search?has_delivery=true" data-link>С доставкой</a>
                </nav>}
            </header>
        );
    }
}
