let initial: { path: string; token: string } | undefined;

function readAndRemoveToken(): string | null {
    const url = new URL(location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const token = fragment.get('token') ?? url.searchParams.get('token');
    if (token === null) return null;

    url.searchParams.delete('token');
    if (fragment.has('token')) url.hash = '';
    history.replaceState(history.state, '', url);
    return token;
}

export function captureMailToken(): void {
    const path = location.pathname;
    if (path !== '/reset-password' && path !== '/verify-email') return;
    const token = readAndRemoveToken();
    if (token !== null) initial = { path, token };
}

export function takeMailToken(): string {
    const saved = initial;
    initial = undefined;
    return readAndRemoveToken() ?? (saved?.path === location.pathname ? saved.token : '');
}
