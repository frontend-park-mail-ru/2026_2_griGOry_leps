import type { RouteOptions } from 'goget-router';
import { GuestState } from '@/components/guest-state/guest-state';
import { ProfilePage, loadProfileOverview } from '@/pages/profile-page/profile-page';
import { getUser } from '@/lib/user';
import { loadCheckout, loadOrder, loadOrders } from '@/app/loaders/orders';
import { loadProfile, loadResetPassword } from '@/app/loaders/user';
import { loadCategories, loadHome, loadListingEdit, loadListingNew, loadListingPage } from '@/app/loaders/listings';
import type { Page } from '@/app/page';
import { handleLogout } from '@/app/auth';
import { FavoritesPage } from '@/pages/favorites-page/favorites-page';

import { HomePage } from '@/pages/home-page/home-page';
import { SearchPage } from '@/pages/search-page/search-page';
import { CategoriesPage } from '@/pages/categories-page/categories-page';
import { CategoryPage } from '@/pages/category-page/category-page';
import { LoginPage } from '@/pages/login-page/login-page';
import { RegisterPage } from '@/pages/register-page/register-page';
import { ForgotPasswordPage } from '@/pages/forgot-password-page/forgot-password-page';
import { ResetPasswordPage } from '@/pages/reset-password-page/reset-password-page';
import { VerifyEmailPage, loadVerifyEmail } from '@/pages/verify-email-page/verify-email-page';
import { TermsPage } from '@/pages/terms-page/terms-page';
import { HelpPage, topics } from '@/pages/help-page/help-page';
import { NotFoundPage } from '@/pages/not-found-page/not-found-page';
import { ListingLoading, ListingPage } from '@/pages/listing-page/listing-page';
import { ListingFormPage } from '@/pages/listing-form-page/listing-form-page';
import { CartPage } from '@/pages/cart-page/cart-page';
import { checkoutView } from '@/pages/checkout-page/checkout-page';
import { OrderPage } from '@/pages/order-page/order-page';
import { OrdersPage } from '@/pages/orders-page/orders-page';
import { MyListingsPage, type MyListingsTab } from '@/pages/my-listings-page/my-listings-page';
import { ProfileEditPage } from '@/pages/profile-edit-page/profile-edit-page';
import { ChatPage } from '@/pages/chat-page/chat-page';
import { ModerationPage } from '@/pages/moderation-page/moderation-page';
import { AddressesPage } from '@/pages/addresses-page/addresses-page';
import { SellerPage, type SellerTab } from '@/pages/seller-page/seller-page';

export type RouteRegistrar = <T = undefined>(path: string | null, page: Page<T>, options?: RouteOptions) => void;

export function registerRoutes(route: RouteRegistrar): void {
    function sellerRoute(path: string, tab: SellerTab) {
        route(path, {
            name: 'seller',
            layout: 'mobile-content',
            view: (_, { id }) => <SellerPage sellerId={Number(id)} tab={tab} authorized={getUser() !== null} />,
        });
    }

    function myListingsRoute(path: string, tab: MyListingsTab) {
        route(path, {
            name: 'my-listings',
            layout: 'mobile-content',
            load: loadProfile,
            view: (profile) => <MyListingsPage tab={tab} profile={profile} onLogout={handleLogout} />,
        }, { requireAuth: true });
    }

    route('/', {
        name: 'home',
        load: loadHome,
        view: (data) => <HomePage {...data} />,
    });
    
    route('/search', {
        name: 'search',
        layout: 'mobile-content',
        view: () => <SearchPage />,
    });
    
    route('/categories', {
        name: 'categories',
        layout: 'mobile-content',
        tone: 'gray',
        load: loadCategories,
        view: ({ categories }) => <CategoriesPage categories={categories} />,
    });
    route('/category/:slug', {
        name: 'category',
        tone: 'gray',
        view: (_, { slug }) => <CategoryPage slug={slug} />,
    });
    route('/listing/new', {
        name: 'listing-new',
        layout: 'mobile-content',
        tone: 'gray',
        load: async () => getUser() ? await loadListingNew() : null,
        view: (data) => getUser() && data ? (
            <ListingFormPage categories={data.categories} />
        ) : (
            <section class="guest-page">
                <h1 class="guest-page__heading">Разместить объявление</h1>
                <GuestState section="create" />
            </section>
        ),
    });
    route('/listing/:id/edit', {
        name: 'listing-edit',
        layout: 'mobile-content',
        tone: 'gray',
        load: loadListingEdit,
        view: ({ listing, categories }) => (listing
            ? <ListingFormPage listing={listing} categories={categories} />
            : <NotFoundPage />),
    }, { requireAuth: true });
    route('/listing/:id', {
        name: 'listing',
        layout: 'mobile-content',
        tone: 'gray',
        load: loadListingPage,
        loading: ListingLoading,
        view: ({ listing, similar }) => (listing
            ? <ListingPage listing={listing} similar={similar} user={getUser()} />
            : <NotFoundPage />),
    });
    route('/favorites', {
        name: 'favorites',
        layout: 'mobile-content',
        tone: 'gray',
        view: () => <FavoritesPage />,
    });
    route('/cart', {
        name: 'cart',
        layout: 'mobile-content',
        tone: 'gray',
        view: () => getUser() ? <CartPage /> : (
            <section class="guest-page">
                <h1 class="guest-page__heading">Корзина</h1>
                <GuestState section="cart" />
            </section>
        ),
    });
    route('/checkout', { name: 'checkout', layout: 'mobile-content', tone: 'gray', load: loadCheckout, view: checkoutView }, { requireAuth: true });
    route('/orders/:id', {
        name: 'order',
        layout: 'mobile-content',
        tone: 'gray',
        load: ({ id }) => loadOrder(id),
        view: (order) => (order ? <OrderPage order={order} /> : <NotFoundPage />),
    }, { requireAuth: true });
    route('/login', { name: 'login', layout: 'auth', view: () => <LoginPage /> }, { guestOnly: true });
    route('/register', { name: 'register', layout: 'auth', view: () => <RegisterPage /> }, { guestOnly: true });
    route('/forgot-password', {
        name: 'forgot-password',
        layout: 'auth',
        view: () => <ForgotPasswordPage />,
    }, { guestOnly: true });
    route('/reset-password', {
        name: 'reset-password',
        layout: 'auth',
        load: loadResetPassword,
        view: (data) => <ResetPasswordPage {...data} />,
    });
    route('/verify-email', {
        name: 'verify-email',
        layout: 'auth',
        load: loadVerifyEmail,
        view: (data) => <VerifyEmailPage {...data} />,
    });
    route('/terms', { name: 'terms', view: () => <TermsPage /> });
    route('/help', { name: 'help', view: () => <HelpPage /> });
    for (const topic of topics) {
        route(topic.path, { name: topic.path.slice(1).replace('/', '-'), view: () => <HelpPage topic={topic} /> });
    }
    route('/profile', { name: 'profile', layout: 'mobile-content', load: loadProfileOverview, view: data => <ProfilePage {...data} /> });
    route('/profile/orders', {
        name: 'orders', layout: 'mobile-content', tone: 'gray', load: loadOrders,
        view: data => <OrdersPage {...data} onLogout={handleLogout} />,
    }, { requireAuth: true });
    route('/profile/messages', {
        name: 'messages', layout: 'mobile-content', tone: 'gray', load: loadProfile,
        view: profile => <ChatPage profile={profile} onLogout={handleLogout} />,
    }, { requireAuth: true });
    route('/profile/messages/:id', {
        name: 'message-thread', layout: 'mobile-content', tone: 'gray', load: loadProfile,
        view: (profile, { id }) => <ChatPage profile={profile} target={{ chatID: Number(id) }} onLogout={handleLogout} />,
    }, { requireAuth: true });
    route('/profile/messages/listing/:id', {
        name: 'listing-chat', layout: 'mobile-content', tone: 'gray', load: loadProfile,
        view: (profile, { id }) => <ChatPage profile={profile} target={{ listingID: Number(id) }} onLogout={handleLogout} />,
    }, { requireAuth: true });
    myListingsRoute('/profile/listings', 'active');
    myListingsRoute('/profile/listings/review', 'review');
    myListingsRoute('/profile/listings/closed', 'closed');
    myListingsRoute('/profile/listings/drafts', 'drafts');
    route('/profile/moderation', {
        name: 'moderation',
        load: loadProfile,
        view: (profile) => <ModerationPage profile={profile} onLogout={handleLogout} />,
    }, { requireAuth: true });
    route('/profile/edit', {
        name: 'profile-edit',
        layout: 'mobile-content',
        load: loadProfile,
        view: (profile) => <ProfileEditPage profile={profile} onLogout={handleLogout} />,
    }, { requireAuth: true });
    route('/profile/addresses', {
        name: 'profile-addresses',
        layout: 'mobile-content',
        load: loadProfile,
        view: (profile) => <AddressesPage profile={profile} onLogout={handleLogout} />,
    }, { requireAuth: true });
    sellerRoute('/seller/:id', 'listings');
    sellerRoute('/seller/:id/reviews', 'reviews');
    route(null, { name: 'not-found', view: () => <NotFoundPage /> });
}
