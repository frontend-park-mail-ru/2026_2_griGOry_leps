import { render } from 'goget-vdom';
import { Footer } from '@/components/footer/footer';
import { ProfileMenu } from '@/components/profile-menu/profile-menu';
import '@/components/header/header.scss';
import { getMe, logout, type User } from '@/lib/api';
import { EntriesSearch } from './entries-search/entries-search';
import { readHash, type HashFilter } from './hash';
import './style.scss';

async function logoutFromAdmin(): Promise<void> {
    await logout();
    location.assign('/');
}

function Admin({ filter, user }: { filter: HashFilter; user: User | null }) {
    return (
        <div class="oc-layout">
            <header class="header">
                <div class="oc-bar">
                    <a class="oc-brand" href="/" aria-label="На главную GoGet">
                        <img src="/img/goget.svg" alt="GoGet" width="88" height="40" />
                        <span class="oc-brand__name">OnlineConf</span>
                    </a>

                    {user && <ProfileMenu key={user.id} user={user} onLogout={logoutFromAdmin} />}
                </div>
            </header>

            <main class="oc-board">
                <EntriesSearch {...filter} />
            </main>
            <Footer />
        </div>
    );
}

let user: User | null = null;
let filter = readHash(location.hash);
let navigationId = 0;

function showTab() {
    render(document.getElementById('app')!, <Admin key={navigationId} filter={filter} user={user} />);
}

window.addEventListener('hashchange', () => {
    navigationId++;
    filter = readHash(location.hash);
    showTab();
});
showTab();

void getMe().then(me => {
    user = me;
    showTab();
}).catch(() => {
});
