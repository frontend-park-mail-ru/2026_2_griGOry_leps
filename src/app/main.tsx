import { render } from 'goget-vdom';
import './styles/style.scss';

import { Header } from '@/components/header/header';
import { SearchFiltersButton } from '@/components/search-filters-button/search-filters-button';
import { Footer } from '@/components/footer/footer';
import { MobileNav } from '@/components/mobile-nav/mobile-nav';
import { PageError } from '@/components/page-error/page-error';
import { Toast } from '@/components/toast/toast';
import {
    registerRoute,
    registerNotFound,
    setAuthCheck,
    setErrorHandler,
    initRouter,
    recheckGuards,
    resolveRoute,
    type RouteParams,
    type RouteOptions,
} from 'goget-router';
import { ApiError, getMe, onSessionExpired } from '@/lib/api';
import { captureMailToken, clearUser, getUser, subscribe } from '@/lib/user';
import { logError, logWarn, getToast, subscribeToast } from '@/lib/core';
import { loadCurrentUser } from '@/app/loaders/user';
import { getCartCount, refreshCartCount, subscribeCartCount } from '@/lib/cart';
import { searchSettings, refreshSearchSettings, subscribeSearchSettings, watchSearchSettings } from '@/lib/search';
import type { PageView, Page } from '@/app/page';
import { handleLogout } from '@/app/auth';
import { registerRoutes } from '@/app/routes';
import { setFavoritesUser, subscribeFavorites } from '@/lib/favorites';
import { startCardAnalytics } from '@/lib/card-analytics';

const app = document.getElementById('app')!;

let currentPage: PageView | null = null;
let navigationId = 0;

function toastView() {
    const toast = getToast();
    return toast ? <Toast key={toast.id} type={toast.type} message={toast.message} action={toast.action} /> : null;
}

function renderApp() {
    app.dataset.layout = currentPage?.layout ?? 'main';
    app.dataset.tone = currentPage?.tone ?? 'white';

    const page = currentPage?.view() ?? null;
    if (currentPage && page && typeof page === 'object' && !Array.isArray(page))
        page.key ??= currentPage.name;

    const settings = searchSettings();
    const path = location.pathname;
    const user = getUser();
    const sellerPage = currentPage?.name.startsWith('seller:');
    const categoryFeed = path.startsWith('/category/');
    const catalog = path === '/categories' || categoryFeed;
    const activeTab = catalog || sellerPage ? '/' : path;

    const showMobileNav = (
        catalog ||
        sellerPage ||
        ['/', '/search', '/cart', '/favorites', '/profile'].includes(path) ||
        (path === '/listing/new' && !user)
    ) && currentPage?.layout !== 'auth';
    render(app, [
        <Header
            home={path === '/' || categoryFeed}
            compact={Boolean(user) && (path === '/profile/messages' || path === '/profile/edit')}
            user={user}
            cartCount={getCartCount()}
            onLogout={handleLogout}
            maxQueryLength={settings?.max_query_length ?? null}
            searchButtonColor={settings?.search_button_color ?? 'blue'}
        />,
        <main id="page">
            {(path === '/' || categoryFeed) && <SearchFiltersButton />}
            {page}
        </main>,
        <Footer />,
        showMobileNav ? <MobileNav active={activeTab} user={user} cartCount={getCartCount()}/> : null,
        toastView(),
    ]);
}

const LOADING_DELAY_MS = 200;

function route<T = undefined>(
    path: string | null,
    { name, layout = 'main', tone = 'white', load, loading, view }: Page<T>,
    options?: RouteOptions,
) {
    const handler = async (params: RouteParams = {}) => {
        const id = ++navigationId;
        const key = [name, ...Object.values(params), location.search].join(':');

        let data = undefined as T;
        const loadingTimer = loading ? setTimeout(() => {
            if (id !== navigationId) return;
            currentPage = { name: `${key}-loading`, layout, tone, view: loading };
            renderApp();
        }, LOADING_DELAY_MS) : undefined;
        try {
            if (load) data = await load(params);
        } catch (err) {
            clearTimeout(loadingTimer);
            logError(`Не удалось загрузить страницу ${path ?? '404'}:`, err);
            if (id !== navigationId) return;

            const network = err instanceof ApiError && err.network;

            currentPage = { name: `${key}-error`, layout, tone, view: () => <PageError network={network} onRetry={() => handler(params)} /> };
            renderApp();
            return;
        }
        clearTimeout(loadingTimer);
        if (id !== navigationId) return;

        currentPage = { name: key, layout, tone, view: () => view(data, params) };
        renderApp();
    };

    if (path === null) registerNotFound(handler);
    else registerRoute(path, handler, options);
}

async function start() {
    captureMailToken();
    render(app, <div class="app-loader" aria-label="Загрузка" />);

    setAuthCheck(() => getUser() !== null);
    setErrorHandler(logError);
    await loadCurrentUser();
    subscribe(user => setFavoritesUser(user?.id ?? null));
    setFavoritesUser(getUser()?.id ?? null);
    subscribeFavorites(renderApp);
    subscribe(renderApp);
    subscribe((user) => void refreshCartCount(Boolean(user)));
    subscribeToast(renderApp);
    subscribeCartCount(renderApp);
    subscribeSearchSettings(renderApp);
    subscribe(() => void refreshSearchSettings());
    void refreshSearchSettings();
    watchSearchSettings();
    void refreshCartCount(Boolean(getUser()));

    onSessionExpired(() => {
        if (!getUser()) return;
        clearUser();
        if (location.pathname === '/') void resolveRoute();
        else recheckGuards();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && getUser()) getMe().catch(() => null);
    });

    registerRoutes(route);
    startCardAnalytics();
    initRouter();
}

if (app) void start();

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/serv_work.js', { updateViaCache: 'none' }).catch((error) => {
        logWarn('Не удалось зарегистрировать service worker:', error);
    });
}
