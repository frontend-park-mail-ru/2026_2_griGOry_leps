import type { Child } from 'goget-vdom';
import type { RouteParams } from 'goget-router';

export type Layout = 'main' | 'auth' | 'mobile-content';

export type Tone = 'white' | 'gray';

export interface PageView {
    name: string;
    layout: Layout;
    tone: Tone;
    view: () => Child;
}

export interface Page<T> {
    name: string;
    layout?: Layout;
    tone?: Tone;
    load?: (params: RouteParams) => Promise<T>;
    loading?: () => Child;
    view: (data: T, params: RouteParams) => Child;
}
