import { ensureOk, json } from './errors';
import { request } from './request';
import { jsonBody, query } from './utils';

export interface Chat {
    id: number;
    peer: { id: number; first_name: string; avatar_url: string };
    listing: {
        id: number | null;
        title: string;
        status: 'active' | 'closed' | 'sold' | 'unavailable';
        price: string | null;
        image_url: string;
        is_free: boolean;
    };
    can_send: boolean;
    unread_count: number;
    last_message: string;
    last_message_id: number;
    last_sender_id: number;
    last_message_at: string | null;
}

export interface ChatMessage {
    id: number;
    sender_id: number;
    text: string;
    sent_at: string;
    is_auto_reply?: boolean;
}

export interface SellerAutoReply {
    enabled: boolean;
    text: string;
}

export async function getSellerAutoReply(): Promise<SellerAutoReply> {
    return json(await request('/me/chat-auto-reply'));
}

export async function saveSellerAutoReply(reply: SellerAutoReply): Promise<SellerAutoReply> {
    return json(await request('/me/chat-auto-reply', { method: 'PUT', ...jsonBody(reply) }));
}

export interface ChatPage {
    items: Chat[];
    next_before: number;
}

export interface ChatHistory {
    chat: Chat;
    items: ChatMessage[];
    has_more: boolean;
}

export type ChatTarget = { listingID: number } | { chatID: number };

export async function listChats(before?: number): Promise<ChatPage> {
    return json(await request('/chats' + query({ before })));
}

export async function previewChat(id: number): Promise<Chat> {
    return json(await request(`/listings/${id}/chat`));
}

export async function chatHistory(id: number, cursor: { before?: number; after?: number } = {}): Promise<ChatHistory> {
    return json(await request(`/chats/${id}/messages` + query(cursor)));
}

export async function sendChat(target: ChatTarget, key: string, text: string): Promise<{ chat_id: number; message: ChatMessage }> {
    const path = 'chatID' in target ? `/chats/${target.chatID}/messages` : `/listings/${target.listingID}/chat`;
    return json(await request(path, { method: 'POST', headers: { 'Idempotency-Key': key }, ...jsonBody({ text }) }));
}

export async function readChat(id: number, messageID: number): Promise<void> {
    await ensureOk(await request(`/chats/${id}/read`, { method: 'PATCH', ...jsonBody({ through_message_id: messageID }) }));
}
