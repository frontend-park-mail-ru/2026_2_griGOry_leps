import { Component } from 'goget-vdom';
import { redirect, canGoBack } from 'goget-router';
import { AccountState } from '@/components/guest-state/guest-state';
import { Button } from '@/components/button/button';
import { ProfileLayout } from '@/components/profile-layout/profile-layout';
import { Skeleton } from '@/components/skeleton/skeleton';
import { UserAvatar } from '@/components/user-avatar/user-avatar';
import {
    ApiError, assetUrl, chatHistory, listChats, newIdempotencyKey, previewChat, readChat, sendChat,
    type Chat, type ChatMessage, type ChatTarget, type Profile,
} from '@/lib/api';
import { priceText } from '@/lib/listings';
import './chat-page.scss';

interface Props {
    profile: Profile;
    target?: ChatTarget;
    onLogout: () => Promise<void>;
}

interface State {
    inbox: Chat[] | null;
    inboxError: boolean;
    inboxPageError: boolean;
    inboxPageLoaded: boolean;
    nextBefore: number;
    chat: Chat | null;
    threadError: string;
    messages: ChatMessage[];
    moreHistory: boolean;
    historyError: boolean;
    draft: string;
    sendError: string;
    sending: boolean;
    loadingOlder: boolean;
    loadingInboxPage: boolean;
}

interface Draft {
    text: string;
    attempt?: { key: string; text: string };
}

const drafts = new Map<string, Draft>();
const pollMS = 5000;
const maxLength = 2000;
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

export const chatListPath = '/profile/messages';
export const chatPath = (id: number) => `${chatListPath}/${id}`;
export const listingChatPath = (id: number) => `${chatListPath}/listing/${id}`;

const peerName = (chat: Chat) => chat.peer.first_name || 'Пользователь GoGet';
const title = (chat: Chat) => chat.listing.title || 'Объявление';
const listingStatusText: Record<Exclude<Chat['listing']['status'], 'active'>, string> = {
    closed: 'Снято с продажи',
    sold: 'Продано',
    unavailable: 'Объявление недоступно',
};

function chatTime(value: string) {
    const date = new Date(value);
    return date.toDateString() === new Date().toDateString() ? time.format(date) : shortDate.format(date);
}

function mergeById<T extends { id: number }>(older: T[], newer: T[]): T[] {
    const all = new Map(older.map(item => [item.id, item]));
    for (const item of newer) all.set(item.id, item);
    return [...all.values()];
}

export class ChatPage extends Component<Props, State> {
    private readonly pathname = location.pathname;
    private draftKey = this.props.target
        ? ('chatID' in this.props.target
            ? this.chatDraftKey(this.props.target.chatID)
            : `${this.props.profile.id}:${listingChatPath(this.props.target.listingID)}`)
        : '';
    private draft: Draft = { ...(drafts.get(this.draftKey) ?? { text: '' }) };
    state: State = {
        inbox: null, inboxError: false, inboxPageError: false, inboxPageLoaded: false,
        nextBefore: 0, chat: null, threadError: '',
        messages: [], moreHistory: false, historyError: false,
        draft: this.draft.text, sendError: '', sending: false, loadingOlder: false, loadingInboxPage: false,
    };

    private mounted = false;
    private refreshingInbox = false;
    private refreshingThread = false;
    private pendingSend = false;
    private syncedThrough: number | undefined;
    private markedThrough = 0;
    private readPending = false;
    private timer: ReturnType<typeof setInterval> | undefined;
    private log: HTMLElement | null = null;
    private thread: HTMLElement | null = null;
    private scrollToEnd = false;
    private restoreScroll: { top: number; height: number } | null = null;

    componentDidMount() {
        this.mounted = true;
        this.refresh();
        this.timer = setInterval(this.refresh, pollMS);
        document.addEventListener('visibilitychange', this.onVisibility);
        window.visualViewport?.addEventListener('resize', this.updateViewport);
        window.visualViewport?.addEventListener('scroll', this.updateViewport);
        this.updateViewport();
    }

    componentWillUnmount() {
        this.mounted = false;
        clearInterval(this.timer);
        document.removeEventListener('visibilitychange', this.onVisibility);
        window.visualViewport?.removeEventListener('resize', this.updateViewport);
        window.visualViewport?.removeEventListener('scroll', this.updateViewport);
    }

    componentDidUpdate() {
        this.updateViewport();
        if (!this.log) return;
        if (this.restoreScroll) {
            this.log.scrollTop = this.restoreScroll.top + this.log.scrollHeight - this.restoreScroll.height;
            this.restoreScroll = null;
        }
        if (this.scrollToEnd) {
            this.log.scrollTop = this.log.scrollHeight;
            this.scrollToEnd = false;
        }
        void this.markShown();
    }

    private updateViewport = () => {
        const { visualViewport } = window;
        const thread = this.thread;
        if (!visualViewport || !thread || !this.props.target) return;

        // При зуме браузер сам перемещает видимую область.
        const height = visualViewport.scale === 1 ? `${Math.floor(visualViewport.height)}px` : '';
        const top = visualViewport.scale === 1 ? `${Math.floor(visualViewport.offsetTop)}px` : '';
        if (thread.style.getPropertyValue('--chat-height') === height &&
            thread.style.getPropertyValue('--chat-viewport-top') === top) return;

        const atEnd = this.nearEnd();
        thread.style.setProperty('--chat-height', height);
        thread.style.setProperty('--chat-viewport-top', top);
        if (atEnd && this.log) this.log.scrollTop = this.log.scrollHeight;
    };

    private onVisibility = () => {
        if (document.visibilityState === 'visible') this.refresh();
    };

    private refresh = () => {
        if (document.hidden) return;
        void this.refreshInbox();
        if (this.props.target) void this.refreshThread();
    };

    private refreshInbox = async () => {
        if (this.refreshingInbox || this.state.loadingInboxPage) return;
        this.refreshingInbox = true;
        try {
            const page = await listChats();
            if (!this.mounted) return;
            this.setState(prev => ({
                inbox: this.mergeInbox(prev.inbox ?? [], page.items),
                inboxError: false,
                nextBefore: prev.inboxPageLoaded || prev.inboxPageError ? prev.nextBefore : page.next_before,
            }));
        } catch {
            if (this.mounted) this.setState({ inboxError: true });
        } finally {
            this.refreshingInbox = false;
        }
    };

    private mergeInbox(previous: Chat[], incoming: Chat[]) {
        return mergeById(previous, incoming).sort((a, b) => b.last_message_id - a.last_message_id);
    }

    private loadInboxPage = async () => {
        const { nextBefore, loadingInboxPage } = this.state;
        if (!nextBefore || loadingInboxPage || this.refreshingInbox) return;
        this.setState({ loadingInboxPage: true });
        this.refreshingInbox = true;
        try {
            const page = await listChats(nextBefore);
            if (!this.mounted) return;
            this.setState(prev => ({
                inbox: this.mergeInbox(prev.inbox ?? [], page.items),
                nextBefore: page.next_before,
                inboxPageError: false,
                inboxPageLoaded: true,
            }));
        } catch {
            if (this.mounted) this.setState({ inboxPageError: true });
        } finally {
            this.refreshingInbox = false;
            if (this.mounted) this.setState({ loadingInboxPage: false });
        }
    };

    private refreshThread = async () => {
        const { target } = this.props;
        if (!target || this.refreshingThread || this.state.loadingOlder) return;
        this.refreshingThread = true;
        try {
            const room = this.state.chat;
            let id = room?.id ?? ('chatID' in target ? target.chatID : 0);
            if (!id && 'listingID' in target) {
                const preview = await previewChat(target.listingID);
                if (!this.mounted) return;
                id = preview.id;
                if (!id) {
                    this.setState({ chat: preview, threadError: '' });
                    return;
                }
            }

            const last = this.syncedThrough;
            const page = await chatHistory(id, { after: last });
            if (!this.mounted) return;
            this.bindDraftToChat(page.chat.id);
            this.syncedThrough = page.items.at(-1)?.id ?? last;
            if (!last || this.nearEnd()) this.scrollToEnd = true;
            this.setState(prev => ({
                chat: page.chat,
                draft: this.draft.text,
                threadError: '',
                messages: mergeById(prev.messages, page.items).sort((a, b) => a.id - b.id),
                moreHistory: last ? prev.moreHistory : page.has_more,
            }));
        } catch (error) {
            if (!this.mounted) return;
            const unavailable = error instanceof ApiError && (error.status === 404 || error.status === 409);
            if (unavailable) {
                this.syncedThrough = undefined;
                this.setState({ chat: null, messages: [], moreHistory: false, historyError: false, threadError: 'Диалог недоступен' });
            } else {
                this.setState({ threadError: 'Не удалось загрузить переписку.' });
            }
        } finally {
            this.refreshingThread = false;
        }
    };

    private loadOlder = async () => {
        const { chat, messages, loadingOlder } = this.state;
        if (!chat?.id || !messages.length || loadingOlder || this.refreshingThread) return;
        this.refreshingThread = true;
        this.setState({ loadingOlder: true, historyError: false });
        try {
            const page = await chatHistory(chat.id, { before: messages[0].id });
            if (!this.mounted) return;
            if (this.log) this.restoreScroll = { top: this.log.scrollTop, height: this.log.scrollHeight };
            this.setState(prev => ({
                chat: page.chat,
                messages: mergeById(prev.messages, page.items).sort((a, b) => a.id - b.id),
                moreHistory: page.has_more,
            }));
        } catch {
            if (this.mounted) this.setState({ historyError: true });
        } finally {
            this.refreshingThread = false;
            if (this.mounted) this.setState({ loadingOlder: false });
        }
    };

    private nearEnd() {
        const log = this.log;
        return !log || log.scrollHeight - log.clientHeight - log.scrollTop < 36;
    }

    private markShown = async () => {
        const { chat, messages } = this.state;
        if (!chat?.id || this.readPending || document.hidden || !this.nearEnd()) return;
        if (chat.last_message_id > (this.syncedThrough ?? 0)) return;
        let through = 0;
        for (const message of messages) {
            if (message.sender_id !== this.props.profile.id) through = message.id;
        }
        if (through <= this.markedThrough) return;
        this.readPending = true;
        try {
            await readChat(chat.id, through);
            this.markedThrough = through;
            if (!this.mounted) return;
            this.setState(prev => ({
                inbox: prev.inbox?.map(room => room.id === chat.id && room.last_message_id <= chat.last_message_id
                    ? { ...room, unread_count: 0 } : room) ?? null,
            }));
        } catch {
            // Следующая загрузка переписки повторит отметку прочтения.
        } finally {
            this.readPending = false;
        }
    };

    private chatDraftKey(id: number) {
        return `${this.props.profile.id}:${chatPath(id)}`;
    }

    private bindDraftToChat(id: number) {
        const key = this.chatDraftKey(id);
        if (key === this.draftKey) return;

        const previous = drafts.get(this.draftKey);
        const saved = drafts.get(key) ?? previous;
        if (saved) drafts.set(key, saved);
        drafts.delete(this.draftKey);
        this.draftKey = key;
        this.draft = { ...(saved ?? { text: '' }) };
    }

    private onInput = (event: Event) => {
        const value = (event.currentTarget as HTMLTextAreaElement).value;
        this.draft.text = value;
        drafts.set(this.draftKey, this.draft);
        // Черновики живут в памяти вкладки и привязаны к аккаунту.
        if (drafts.size > 30) {
            const first = drafts.keys().next().value;
            if (first) drafts.delete(first);
        }
        this.setState({ draft: value, sendError: '' });
    };

    private send = async (event: Event) => {
        event.preventDefault();
        const { chat } = this.state;
        const { target } = this.props;
        const text = this.draft.text.trim();
        if (this.pendingSend || !target || !chat?.can_send || !text || [...text].length > maxLength) return;
        this.pendingSend = true;
        this.setState({ sending: true, sendError: '' });
        const attempt = this.draft.attempt?.text === text ? this.draft.attempt : { key: newIdempotencyKey(), text };
        this.draft.attempt = attempt;
        const draftKey = this.draftKey;
        drafts.set(draftKey, this.draft);
        try {
            const result = await sendChat(chat.id ? { chatID: chat.id } : target, attempt.key, text);
            const keys = new Set([draftKey, this.chatDraftKey(result.chat_id)]);
            for (const key of keys) {
                const saved = drafts.get(key);
                if (saved?.attempt === attempt && saved.text.trim() === text) drafts.delete(key);
            }
            if (!this.mounted) return;
            this.draft = { ...(drafts.get(this.draftKey) ?? { text: '' }) };
            const onSamePage = location.pathname === this.pathname;
            if (onSamePage && (!chat.id || 'listingID' in target)) {
                const fromListing = 'listingID' in target
                    ? `?fromListing=${target.listingID}`
                    : '';

                redirect(`${chatPath(result.chat_id)}${fromListing}`);
                return;
            }

            this.scrollToEnd = true;
            this.setState(prev => ({
                draft: this.draft.text,
                messages: mergeById(prev.messages, [result.message]).sort((a, b) => a.id - b.id),
            }));
            if (onSamePage) this.refresh();
        } catch (error) {
            if (!this.mounted) return;
            if (error instanceof ApiError && error.status === 409) void this.refreshThread();
            this.setState({ sendError: 'Не удалось отправить. Текст сохранён.' });
        } finally {
            this.pendingSend = false;
            if (this.mounted) this.setState({ sending: false });
        }
    };

    private renderInbox() {
        const { inbox, inboxError, inboxPageError, nextBefore, loadingInboxPage, chat } = this.state;
        const empty = inbox?.length === 0 && !inboxError;
        return <aside class={empty ? 'chat-page__inbox chat-page__inbox--empty' : 'chat-page__inbox'} aria-label="Диалоги">
            <h2 class="chat-page__heading chat-page__inbox-title">Диалоги</h2>
            {inboxError && <div class="chat-page__notice" role="status">
                <p class="chat-page__text">Не удалось загрузить диалоги.</p>
                <Button text="Повторить" variant="secondary" onClick={this.refreshInbox} />
            </div>}
            {inbox?.map(room => <a
                key={room.id}
                href={chatPath(room.id)}
                data-link
                class={room.id === chat?.id ? 'chat-page__row chat-page__row--selected' : 'chat-page__row'}
                aria-current={room.id === chat?.id ? 'page' : undefined}
            >
                <UserAvatar user={{ ...room.peer, first_name: peerName(room), email: '' }} class="chat-page__avatar" />
                <div class="chat-page__preview">
                    <strong class="chat-page__preview-line chat-page__preview-name">{peerName(room)}</strong>
                    <span class="chat-page__preview-line">{title(room)}</span>
                    <span class={room.unread_count ? 'chat-page__preview-line chat-page__unread-preview' : 'chat-page__preview-line'}>
                        {room.last_sender_id === this.props.profile.id ? 'Вы: ' : ''}{room.last_message}
                    </span>
                </div>
                <div class="chat-page__status">
                    {room.last_message_at && <time dateTime={room.last_message_at}>{chatTime(room.last_message_at)}</time>}
                    {room.unread_count > 0 && <span class="chat-page__badge" aria-label={`Непрочитанные: ${room.unread_count}`}>
                        {room.unread_count > 99 ? '99+' : room.unread_count}
                    </span>}
                </div>
            </a>)}
            {inbox === null && !inboxError && <Skeleton width="100%" height={80} radius={12} />}
            {empty && <>
                <div class="chat-page__notice chat-page__notice--desktop">
                    <p class="chat-page__text">Пока нет сообщений</p>
                    <a class="chat-page__link" href="/" data-link>К объявлениям</a>
                </div>
                {!this.props.target && <div class="chat-page__mobile-empty">
                    <AccountState section="messages" title="Пока нет сообщений"
                        text="Напишите продавцу, чтобы начать общение."
                        action={{ label: 'Смотреть объявления', href: '/' }} />
                </div>}
            </>}
            {inboxPageError && <p class="chat-page__text" role="status">Не удалось загрузить другие диалоги.</p>}
            {nextBefore > 0 && <Button text={inboxPageError ? 'Повторить загрузку' : 'Показать ещё'} variant="secondary"
                disabled={loadingInboxPage} onClick={this.loadInboxPage} />}
        </aside>;
    }

    private setThreadRef = (element: HTMLElement | null) => {
        this.thread = element;
    };

    private renderThread() {
        const { chat, messages, draft, sending, sendError, threadError, loadingOlder, moreHistory, historyError } = this.state;
        const { target } = this.props;
        const fromListing = target && 'listingID' in target
            ? target.listingID
            : Number(new URLSearchParams(location.search).get('fromListing'));

        const backPath = fromListing
            ? `/listing/${fromListing}`
            : chatListPath;

        const mobileBack = <a
            class="chat-page__back"
            href={backPath}
            data-link
            aria-label={fromListing ? 'К объявлению' : 'К списку сообщений'}
            onClick={(event: MouseEvent) => {
                if (fromListing && canGoBack()) {
                    event.preventDefault();
                    history.back();
                }
            }}
        >
            <img class="chat-page__back-icon" src="/img/chevron.svg" alt="" width="24" height="24" />
        </a>;
        if (!chat) {
            return <section class="chat-page__thread chat-page__thread--empty" ref={this.setThreadRef}>
                {target && <header class="chat-page__mobile-header">{mobileBack}</header>}
                <div class="chat-page__empty-state">
                    {threadError ? <>
                        <h2 class="chat-page__heading">{threadError}</h2>
                        {threadError !== 'Диалог недоступен' && <Button text="Повторить" variant="secondary" onClick={this.refreshThread} />}
                        <a class="chat-page__link chat-page__desktop-back" href={chatListPath} data-link>К сообщениям</a>
                    </> : target ? <p class="chat-page__text" role="status">Загружаем переписку…</p> : this.state.inbox?.length === 0
                        ? <><h2 class="chat-page__heading">Пока нет сообщений</h2><p class="chat-page__text">Откройте объявление, чтобы написать продавцу.</p><a class="chat-page__link" href="/" data-link>К объявлениям</a></>
                        : <h2 class="chat-page__heading">Выберите диалог</h2>}
                </div>
            </section>;
        }
        const image = assetUrl(chat.listing.image_url);
        const length = [...draft.trim()].length;
        const { listing } = chat;
        return <section class="chat-page__thread" ref={this.setThreadRef}>
            <header class="chat-page__header">
                {mobileBack}
                <div class="chat-page__peer">
                    <UserAvatar user={{ ...chat.peer, first_name: peerName(chat), email: '' }} class="chat-page__avatar" />
                    <h2 class="chat-page__heading chat-page__peer-name">{peerName(chat)}</h2>
                </div>
            </header>
            <div class="chat-page__listing">
                {image && <img class="chat-page__listing-image" src={image} alt="" width="48" height="48" />}
                <div class="chat-page__listing-info">
                    <strong class="chat-page__listing-title">{title(chat)}</strong>
                    <span class="chat-page__listing-status">
                        {listing.status === 'active' ? priceText(listing) : listingStatusText[listing.status]}
                    </span>
                </div>
                {listing.id && listing.status !== 'unavailable' && <a class="chat-page__link chat-page__listing-link"
                    href={`/listing/${listing.id}`} data-link>Смотреть</a>}
            </div>
            {threadError && <div class="chat-page__notice" role="status">
                {threadError} <Button text="Повторить" variant="secondary" onClick={this.refreshThread} />
            </div>}
            <div class="chat-page__history" ref={(el) => { this.log = el; }}
                onScroll={this.markShown} role="log" aria-label="История сообщений" tabIndex={0}>
                {moreHistory && <Button text={historyError ? 'Повторить загрузку' : 'Показать предыдущие'}
                    variant="secondary" disabled={loadingOlder} onClick={this.loadOlder} />}
                {historyError && <p class="chat-page__text" role="status">Не удалось загрузить предыдущие сообщения.</p>}
                {messages.length === 0 && <div class="chat-page__zero"><h3 class="chat-page__subtitle">Начните переписку</h3>
                    <p class="chat-page__text">Спросите продавца о товаре или договоритесь о встрече.</p></div>}
                {messages.map((m, i) => {
                    const day = new Date(m.sent_at).toDateString();
                    const previous = i ? new Date(messages[i - 1].sent_at).toDateString() : '';
                    return <div key={m.id} class="chat-page__message-group">
                        {day !== previous && <span class="chat-page__day">
                            {day === new Date().toDateString() ? 'Сегодня' : fullDate.format(new Date(m.sent_at))}
                        </span>}
                        <div class={m.sender_id === this.props.profile.id
                            ? 'chat-page__message chat-page__message--mine' : 'chat-page__message'}>
                            <p class="chat-page__text">{m.text}</p>
                            {m.is_auto_reply && <span class="chat-page__message-time">Автоответ</span>}
                            <time class="chat-page__message-time" dateTime={m.sent_at}>{time.format(new Date(m.sent_at))}</time>
                        </div>
                    </div>;
                })}
            </div>
            {chat.can_send ? <form class="chat-page__compose" onSubmit={this.send}>
                {(sendError || length > maxLength) && <p class="chat-page__error" role="alert">
                    {length > maxLength ? 'Максимум 2000 символов в сообщении.' : sendError}
                </p>}
                <div class="chat-page__compose-row">
                    <textarea class="chat-page__field" aria-label="Сообщение" placeholder="Написать сообщение…" rows={2}
                        value={draft} onInput={this.onInput} readonly={sending} />
                    <Button type="submit" text={sending ? 'Отправляем…' : sendError ? 'Повторить' : 'Отправить'}
                        disabled={sending || length === 0 || length > maxLength} />
                </div>
            </form> : <p class="chat-page__notice chat-page__read-only">
                Отправка сообщений недоступна. История переписки сохранена.
            </p>}
        </section>;
    }

    render() {
        const { inbox, inboxError } = this.state;
        const empty = !this.props.target && inbox?.length === 0 && !inboxError;
        const pageClass = this.props.target ? 'chat-page chat-page--open' : empty ? 'chat-page chat-page--empty' : 'chat-page';
        return <ProfileLayout profile={this.props.profile} active="messages" onLogout={this.props.onLogout}>
            <div class={pageClass}>
                <h1 class="chat-page__title">Сообщения</h1>
                <div class="chat-page__grid">
                    {this.renderInbox()}
                    {this.renderThread()}
                </div>
            </div>
        </ProfileLayout>;
    }
}
