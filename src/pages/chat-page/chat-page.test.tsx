import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { chatHistory, listChats, sendChat, type Chat, type ChatMessage, type Profile } from '@/lib/api';
import { ChatPage } from './chat-page';

vi.mock('@/lib/api', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/api')>(),
    getMyListingsCount: vi.fn().mockResolvedValue(0),
    listChats: vi.fn(),
    chatHistory: vi.fn(),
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
});

async function open(room: Chat) {
    vi.mocked(listChats).mockResolvedValue({ items: [room], next_before: 0 });
    render(root, <ChatPage profile={profile} target={{ chatID: room.id }} onLogout={vi.fn()} />);
    await vi.waitFor(() => expect(root.querySelector('textarea')).not.toBeNull());
}

function submit(text?: string) {
    if (text !== undefined) {
        const input = root.querySelector<HTMLTextAreaElement>('textarea')!;
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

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
