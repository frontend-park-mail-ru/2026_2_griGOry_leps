import { Component } from 'goget-vdom';
import type { User } from '@/lib/api';
import { UserAvatar } from '@/components/user-avatar/user-avatar';
import './profile-menu.scss';

interface ProfileMenuProps {
    user: User;
    onLogout: () => Promise<void>;
    clientNavigation?: boolean;
}

interface ProfileMenuState {
    open: boolean;
    loggingOut: boolean;
    logoutError: string;
}

export class ProfileMenu extends Component<ProfileMenuProps, ProfileMenuState> {
    state: ProfileMenuState = { open: false, loggingOut: false, logoutError: '' };
    private root: HTMLElement | null = null;
    private toggle: HTMLButtonElement | null = null;

    componentDidMount() {
        document.addEventListener('click', this.handleDocumentClick, true);
        document.addEventListener('keydown', this.handleDocumentKeyDown);
        document.addEventListener('focusin', this.handleDocumentFocusIn);
    }

    componentWillUnmount() {
        document.removeEventListener('click', this.handleDocumentClick, true);
        document.removeEventListener('keydown', this.handleDocumentKeyDown);
        document.removeEventListener('focusin', this.handleDocumentFocusIn);
    }

    close = () => this.setState({ open: false });

    private handleDocumentClick = (event: MouseEvent) => {
        if (this.state.open && !this.root?.contains(event.target as Node)) this.close();
    };

    private handleDocumentFocusIn = (event: FocusEvent) => {
        if (this.state.open && !this.root?.contains(event.target as Node)) this.close();
    };

    private handleDocumentKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.defaultPrevented || !this.state.open) return;
        this.close();
        this.toggle?.focus();
    };

    private toggleMenu = () => {
        this.setState(({ open }) => ({ open: !open, logoutError: '' }));
    };

    private handleLogout = async () => {
        this.setState({ loggingOut: true, logoutError: '' });
        try {
            await this.props.onLogout();
            this.setState({ open: false, loggingOut: false });
        } catch {
            this.setState({ loggingOut: false, logoutError: 'Не удалось выйти. Попробуйте ещё раз' });
        }
    };

    render() {
        const { user, clientNavigation } = this.props;
        const name = user.first_name || user.email;
        const { open, loggingOut, logoutError } = this.state;
        const clientLink = clientNavigation ? '' : undefined;

        return (
            <div class="profile-menu" ref={(el) => { this.root = el; }}>
                <button
                    type="button"
                    class="profile-menu__toggle"
                    ref={(el) => { this.toggle = el as HTMLButtonElement | null; }}
                    aria-label={name}
                    aria-expanded={String(open)}
                    onClick={this.toggleMenu}
                >
                    <UserAvatar user={user} class="profile-menu__avatar" />
                    <img src="/img/chevron-down.svg" alt="" class="profile-menu__chevron" aria-hidden="true" />
                </button>
                {open && (
                    <div class="profile-menu__panel">
                        <span class="profile-menu__name">{name}</span>
                        <a href="/favorites" data-link={clientLink}
                            class="profile-menu__item" onClick={this.close}>Избранное</a>
                        <a href="/profile/listings" data-link={clientLink}
                            class="profile-menu__item" onClick={this.close}>Мои объявления</a>
                        <a href="/profile/orders" data-link={clientLink}
                            class="profile-menu__item" onClick={this.close}>Покупки</a>
                        <a href="/profile/edit" data-link={clientLink}
                            class="profile-menu__item" onClick={this.close}>Настройки профиля</a>
                        <button type="button" class="profile-menu__item" disabled={loggingOut}
                            onClick={this.handleLogout}>Выйти</button>
                        {logoutError && <span class="profile-menu__error" role="alert">{logoutError}</span>}
                    </div>
                )}
            </div>
        );
    }
}
