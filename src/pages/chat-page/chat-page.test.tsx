import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { redirect } from 'goget-router';
import { ApiError, chatHistory, listChats, previewChat, sendChat, type Chat, type ChatMessage, type ChatTarget, type Profile } from '@/lib/api';
import { ChatPage, chatListPath, chatPath, listingChatPath } from './chat-page';

vi.mock('goget-router', async importOriginal => ({
    ...await importOriginal<typeof import('goget-router')>(),
    redirect: vi.fn(),
}));

vi.mock('@/lib/api', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/api')>(),
    getMyListingsCount: vi.fn().mockResolvedValue(0),
    listChats: vi.fn(),
    chatHistory: vi.fn(),
    previewChat: vi.fn(),
    sendChat: vi.fn(),
    readChat: vi.fn().mockResolvedValue(undefined),
}));

const profile = {
    id: 1, first_name: 'Тимур', email: 'test@example.com', city: null, reviews_count: 0,
    created_at: '2026-01-01T10:00:00Z',
} as unknown as Profile;
const sent_at = '2026-12-06T10:00:00Z';
const makeChat = (id: number, lastId: number): Chat => ({
    id, peer: { id: 2, first_name: 'Анна', avatar_url: '' },
    listing: { id: 10, title: 'Велосипед', status: 'active', price: '24500.00', image_url: '', is_free: false },
    can_send: true, unread_count: 0, last_message: 'Первое сообщение',
    last_message_id: lastId, last_sender_id: 1, last_message_at: sent_at,
});
const initial: ChatMessage = { id: 11, sender_id: 1, text: 'Первое сообщение', sent_at };
let root: HTMLElement;

beforeEach(() => {
    vi.clearAllMocks();
    root = document.createElement('div');
    document.body.append(root);
});

afterEach(() => {
    render(root, null);
    root.remove();
    history.replaceState(null, '', '/');
    vi.useRealTimers();
});

function mount(target?: ChatTarget) {
    render(root, <ChatPage profile={profile} target={target} onLogout={vi.fn()} />);
}

async function open(room: Chat) {
    vi.mocked(listChats).mockResolvedValue({ items: [room], next_before: 0 });
    mount({ chatID: room.id });
    await vi.waitFor(() => expect(root.querySelector('textarea')).not.toBeNull());
}

function typeMessage(text: string) {
    const input = root.querySelector<HTMLTextAreaElement>('textarea')!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

function submit(text?: string) {
    if (text !== undefined) typeMessage(text);
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function clickInboxButton(text: string) {
    const button = [...root.querySelectorAll<HTMLButtonElement>('.chat-page__inbox button')]
        .find(node => node.textContent === text);
    expect(button).toBeDefined();
    button!.click();
}

it('показывает пустой список сообщений и ссылку для возврата в профиль', async () => {
    vi.mocked(listChats).mockResolvedValue({ items: [], next_before: 0 });
    mount();
    await vi.waitFor(() => expect(root.querySelector('.chat-page--empty .guest-state__title')?.textContent).toBe('Пока нет сообщений'));
    expect(root.querySelector('.chat-page__mobile-empty .guest-state__icon svg')).not.toBeNull();
    expect(root.querySelector('.chat-page__mobile-empty .guest-state__action')?.getAttribute('href')).toBe('/');
    expect(root.querySelector('.profile-layout__back')?.getAttribute('href')).toBe('/profile');
});

it('подгружает входящее сообщение, пришедшее до ответа сервера на отправку', async () => {
    const room = makeChat(7, 11);
    const incoming = { id: 12, sender_id: 2, text: 'Ответ продавца', sent_at, is_auto_reply: true };
    const sent = { id: 13, sender_id: 1, text: 'Ещё вопрос', sent_at };
    vi.mocked(chatHistory).mockImplementation(async (_, cursor) => cursor?.after === 11
        ? { chat: makeChat(7, 13), items: [incoming, sent], has_more: false }
        : { chat: room, items: [initial], has_more: false });
    vi.mocked(sendChat).mockResolvedValue({ chat_id: 7, message: sent });
    await open(room);
    submit('Ещё вопрос');

    await vi.waitFor(() => expect(root.querySelector('[role="log"]')?.textContent).toContain('Ответ продавца'));
    const messages = [...root.querySelectorAll('.chat-page__message .chat-page__text')].map(node => node.textContent);
    expect(messages).toEqual(['Первое сообщение', 'Ответ продавца', 'Ещё вопрос']);
    const bubbles = [...root.querySelectorAll('.chat-page__message')];
    expect(bubbles.map(bubble => bubble.textContent?.includes('Автоответ'))).toEqual([false, true, false]);
    expect(chatHistory).toHaveBeenCalledWith(7, { after: 11 });
});

it('возвращает к объявлению до и после загрузки диалога', async () => {
    const preview = makeChat(0, 0);
    vi.mocked(listChats).mockResolvedValue({ items: [], next_before: 0 });
    vi.mocked(previewChat).mockResolvedValue(preview);
    mount({ listingID: 10 });

    const back = () => root.querySelector<HTMLAnchorElement>(
        '.chat-page__thread [aria-label="К объявлению"]'
    );

    expect(back()?.getAttribute('href')).toBe('/listing/10');

    await vi.waitFor(() =>
        expect(root.querySelector('[role="log"]')?.textContent)
            .toContain('Начните переписку')
    );

    expect(back()?.getAttribute('href')).toBe('/listing/10');
    expect(back()?.parentElement?.querySelector('h2')?.textContent).toBe('Анна');
});

it.each([
    { status: 'closed', canSend: true, label: 'Снято с продажи' },
    { status: 'unavailable', canSend: false, label: 'Объявление недоступно' },
] as const)('показывает статус $status и сохраняет историю', async ({ status, canSend, label }) => {
    const room = makeChat(6, initial.id);
    room.listing.status = status;
    room.can_send = canSend;
    vi.mocked(listChats).mockResolvedValue({ items: [room], next_before: 0 });
    vi.mocked(chatHistory).mockResolvedValue({ chat: room, items: [initial], has_more: false });
    mount({ chatID: room.id });

    await vi.waitFor(() => expect(root.querySelector('.chat-page__listing-status')?.textContent).toContain(label));
    expect(root.querySelector('[role="log"]')?.textContent).toContain(initial.text);
    expect(Boolean(root.querySelector('.chat-page__listing-link'))).toBe(canSend);
    expect(Boolean(root.querySelector('textarea'))).toBe(canSend);
});

it('пересчитывает видимую высоту и смещение чата при открытии клавиатуры', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 760, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    try {
        const room = makeChat(5, initial.id);
        vi.mocked(chatHistory).mockResolvedValue({ chat: room, items: [initial], has_more: false });
        await open(room);
        const thread = root.querySelector<HTMLElement>('.chat-page__thread')!;
        expect(thread.style.getPropertyValue('--chat-height')).toBe('760px');

        viewport.height = 430;
        viewport.dispatchEvent(new Event('resize'));
        viewport.offsetTop = 16;
        viewport.dispatchEvent(new Event('scroll'));
        expect(thread.style.getPropertyValue('--chat-height')).toBe('430px');
        expect(thread.style.getPropertyValue('--chat-viewport-top')).toBe('16px');

        viewport.scale = 1.5;
        viewport.dispatchEvent(new Event('resize'));
        expect(thread.style.getPropertyValue('--chat-height')).toBe('');
        expect(thread.style.getPropertyValue('--chat-viewport-top')).toBe('');
    } finally {
        render(root, null);
        vi.unstubAllGlobals();
    }
});

it('сохраняет сообщение после ошибки и повторяет запрос с тем же ключом', async () => {
    const room = makeChat(8, 11);
    const message = { id: 16, sender_id: 1, text: 'В 13:00 удобно?', sent_at };
    vi.mocked(chatHistory).mockResolvedValue({ chat: room, items: [initial], has_more: false });
    vi.mocked(sendChat).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ chat_id: 8, message });
    await open(room);
    submit(message.text);

    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')?.textContent).toContain('Текст сохранён'));
    expect(root.querySelector('textarea')?.value).toBe(message.text);
    submit();
    await vi.waitFor(() => expect(root.querySelector('textarea')?.value).toBe(''));
    expect(sendChat).toHaveBeenCalledTimes(2);
    expect(vi.mocked(sendChat).mock.calls[1]).toEqual(vi.mocked(sendChat).mock.calls[0]);
});

it.each([false, true])('проверяет адрес перед редиректом после отправки (переход: %s)', async (navigated) => {
    const room = makeChat(9, 11);
    const message = { id: 12, sender_id: 1, text: 'Можно забрать вечером?', sent_at };
    vi.mocked(listChats).mockResolvedValue({ items: [room], next_before: 0 });
    vi.mocked(previewChat).mockResolvedValue(room);
    vi.mocked(chatHistory).mockResolvedValue({ chat: room, items: [initial], has_more: false });
    let finishSend!: (result: Awaited<ReturnType<typeof sendChat>>) => void;
    vi.mocked(sendChat).mockReturnValueOnce(new Promise(resolve => { finishSend = resolve; }));
    history.replaceState(null, '', listingChatPath(room.listing.id!));
    mount({ listingID: room.listing.id! });
    await vi.waitFor(() => expect(root.querySelector('textarea')).not.toBeNull());

    submit(message.text);
    if (navigated) history.pushState(null, '', chatPath(10));
    finishSend({ chat_id: room.id, message });

    if (navigated) {
        await vi.waitFor(() => expect(root.querySelector('textarea')?.value).toBe(''));
        expect(redirect).not.toHaveBeenCalled();
        expect(location.pathname).toBe(chatPath(10));
    } else {
        await vi.waitFor(() =>
            expect(redirect).toHaveBeenCalledWith(
                `${chatPath(room.id)}?fromListing=${room.listing.id}`
            )
        );
    }
});

it('загружает историю заново, когда недоступный диалог снова открывается', async () => {
    vi.useFakeTimers();
    const room = makeChat(11, initial.id);
    const earlierPage = { chat: room, items: [initial], has_more: true };
    vi.mocked(chatHistory)
        .mockResolvedValueOnce(earlierPage)
        .mockRejectedValueOnce(new ApiError(404))
        .mockResolvedValue(earlierPage);
    await open(room);

    await vi.advanceTimersByTimeAsync(5000);
    expect(root.textContent).toContain('Диалог недоступен');
    expect(root.querySelector('[role="log"]')).toBeNull();

    await vi.advanceTimersByTimeAsync(5000);
    expect(chatHistory).toHaveBeenNthCalledWith(2, room.id, { after: initial.id });
    expect(chatHistory).toHaveBeenNthCalledWith(3, room.id, { after: undefined });
    expect(root.querySelector('[role="log"]')?.textContent).toContain(initial.text);
    expect(root.textContent).toContain('Показать предыдущие');
});

it('сохраняет черновик под ID диалога при переходах из объявления и из профиля', async () => {
    vi.useFakeTimers();
    const room = makeChat(12, initial.id);
    const listingID = room.listing.id!;
    const text = 'Уточню про самовывоз';
    vi.mocked(listChats).mockResolvedValue({ items: [], next_before: 0 });
    vi.mocked(previewChat).mockResolvedValueOnce(makeChat(0, 0)).mockResolvedValue(room);
    vi.mocked(chatHistory).mockResolvedValue({ chat: room, items: [initial], has_more: false });
    mount({ listingID });
    await vi.waitFor(() => expect(root.querySelector('textarea')).not.toBeNull());
    typeMessage(text);

    await vi.advanceTimersByTimeAsync(5000);
    expect(root.querySelector('[role="log"]')?.textContent).toContain(initial.text);
    render(root, null);

    await open(room);
    expect(root.querySelector('textarea')?.value).toBe(text);
    render(root, null);

    mount({ listingID });
    await vi.waitFor(() => expect(root.querySelector('textarea')?.value).toBe(text));
});

it('повторяет загрузку с тем же курсором и после подгрузки сохраняет следующий курсор', async () => {
    vi.useFakeTimers();
    vi.mocked(listChats)
        .mockResolvedValueOnce({ items: [makeChat(15, 50)], next_before: 50 })
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce({ items: [makeChat(16, 51)], next_before: 51 })
        .mockResolvedValueOnce({ items: [makeChat(17, 40)], next_before: 40 })
        .mockResolvedValueOnce({ items: [makeChat(18, 52)], next_before: 52 })
        .mockResolvedValueOnce({ items: [makeChat(19, 30)], next_before: 0 });
    mount();
    await vi.advanceTimersByTimeAsync(0);

    clickInboxButton('Показать ещё');
    await vi.advanceTimersByTimeAsync(0);
    expect(root.textContent).toContain('Не удалось загрузить другие диалоги.');
    expect(root.textContent).not.toContain('Не удалось загрузить диалоги.');

    await vi.advanceTimersByTimeAsync(5000);
    clickInboxButton('Повторить загрузку');
    await vi.advanceTimersByTimeAsync(0);
    expect(listChats).toHaveBeenNthCalledWith(4, 50);
    expect(root.textContent).not.toContain('Не удалось загрузить другие диалоги.');

    await vi.advanceTimersByTimeAsync(5000);
    clickInboxButton('Показать ещё');
    await vi.advanceTimersByTimeAsync(0);
    expect(listChats).toHaveBeenNthCalledWith(6, 40);
    expect(root.querySelectorAll('.chat-page__row')).toHaveLength(5);
});

it('обновляет курсор первой страницы, когда поллинг добавил больше 25 диалогов', async () => {
    vi.useFakeTimers();
    const items = Array.from({ length: 25 }, (_, index) => makeChat(100 + index, 100 + index));
    vi.mocked(listChats)
        .mockResolvedValueOnce({ items, next_before: 100 })
        .mockResolvedValueOnce({ items: [...items.slice(1), makeChat(125, 125)], next_before: 101 })
        .mockResolvedValueOnce({ items: [makeChat(126, 126)], next_before: 102 })
        .mockResolvedValueOnce({ items: [], next_before: 0 });
    mount();
    await vi.advanceTimersByTimeAsync(10000);

    expect(root.querySelectorAll('.chat-page__row')).toHaveLength(27);
    clickInboxButton('Показать ещё');
    expect(listChats).toHaveBeenNthCalledWith(4, 102);
    await vi.advanceTimersByTimeAsync(0);
});

it('возвращает к списку сообщений при открытии обычного диалога', async () => {
    const room = makeChat(20, initial.id);

    vi.mocked(chatHistory).mockResolvedValue({
        chat: room,
        items: [initial],
        has_more: false,
    });

    await open(room);

    const back = root.querySelector<HTMLAnchorElement>(
        '.chat-page__back'
    );

    expect(back?.getAttribute('href')).toBe(chatListPath);
});

it('возвращает к объявлению после отправки первого сообщения', async () => {
    const room = makeChat(21, initial.id);

    history.replaceState(
        null,
        '',
        `${chatPath(room.id)}?fromListing=10`
    );

    vi.mocked(chatHistory).mockResolvedValue({
        chat: room,
        items: [initial],
        has_more: false,
    });

    await open(room);

    const back = root.querySelector<HTMLAnchorElement>(
        '.chat-page__back'
    );

    expect(back?.getAttribute('href')).toBe('/listing/10');
});
