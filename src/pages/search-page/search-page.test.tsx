import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'goget-vdom';
import { ApiError, getCategoryTree, getListings, searchListings } from '@/lib/api';
import { searchSettings, refreshSearchSettings } from '@/lib/search';
import { SearchFiltersButton } from '@/components/search-filters-button/search-filters-button';
import { SearchPage } from './search-page';
import { groupPoints } from './search-map';
import { closeFilters, filtersAreOpen, openFilters } from './filter-navigation';

vi.mock('@/lib/api', async (importOriginal) => {
    const api = await importOriginal<typeof import('@/lib/api')>();
    return {
        ...api,
        searchListings: vi.fn(),
        getListings: vi.fn(),
        getCategoryTree: vi.fn().mockResolvedValue([]),
    };
});

vi.mock('@/lib/search', async (orig) => ({
    ...await orig<typeof import('@/lib/search')>(),
    searchSettings: vi.fn(),
    refreshSearchSettings: vi.fn(),
}));
const settings = vi.mocked(searchSettings);

const search = vi.mocked(searchListings);
let root: HTMLElement;

beforeEach(() => {
    search.mockReset();
    vi.mocked(getListings).mockReset().mockResolvedValue({ items: [], total: 0, limit: 1, offset: 0 });
    vi.mocked(getCategoryTree).mockResolvedValue([]);
    settings.mockReturnValue({ max_query_length: null, price_sort_enabled: true });
    vi.mocked(refreshSearchSettings).mockReset().mockResolvedValue();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    root = document.createElement('div');
});

it('показывает загрузку, затем карточку со ссылкой на объявление', async () => {
    search.mockResolvedValueOnce({
        items: [{
            id: 7,
            title: 'Горный велосипед',
            price: '15000.00',
            image_url: null,
            city: 'Москва',
            has_delivery: false,
            created_at: '2026-11-01T10:00:00Z',
        }],
        total: 1,
        limit: 24,
        offset: 0,
    });

    history.replaceState(null, '', '/search?q=горный+велосипед');
    render(root, <SearchPage />);

    expect(root.querySelector('h1')?.textContent).toBe('«горный велосипед»');
    expect(root.querySelector('[role="status"]')?.textContent)
        .toContain('Ищем объявления');

    await vi.waitFor(() => {
        expect(root.querySelector('a[href="/listing/7"]')).not.toBeNull();
    });

    expect(root.textContent).toContain('Горный велосипед');
    expect(search).toHaveBeenCalledWith({
        q: 'горный велосипед',
        limit: 24,
        offset: 0,
        filters: {},
    });
});

const bike = {
    id: 7,
    title: 'Горный велосипед',
    price: '15000.00',
    is_free: false,
    image_url: null,
    city: 'Москва',
    has_delivery: false,
    created_at: '2026-11-01T10:00:00Z',
};

it('помечает карточки выдачи источником «search»', async () => {
    search.mockResolvedValueOnce({ items: [bike, { ...bike, id: 8 }], total: 2, limit: 24, offset: 0 });

    history.replaceState(null, '', '/search?q=велосипед');
    render(root, <SearchPage />);

    await vi.waitFor(() => expect(root.querySelectorAll('.product-card')).toHaveLength(2));
    const sources = [...root.querySelectorAll<HTMLElement>('.product-card')].map((card) => card.dataset.cardSource);
    expect(sources).toEqual(['search', 'search']);
});

it('помечает карточку-подсказку источником «search»', async () => {
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 });
    vi.mocked(getListings).mockResolvedValueOnce({ items: [bike], total: 1, limit: 1, offset: 0 });

    history.replaceState(null, '', '/search?q=горный+велосипед');
    render(root, <SearchPage />);

    await vi.waitFor(() => expect(root.querySelector('.search-page__suggestions .product-card')).not.toBeNull());
    expect(root.querySelector<HTMLElement>('.search-page__suggestions .product-card')?.dataset.cardSource).toBe('search');
});

it('показывает сообщение, когда совпадений нет', async () => {
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 });

    history.replaceState(null, '', '/search?q=несуществующий+товар');
    render(root, <SearchPage />);

    await vi.waitFor(() => {
        expect(root.textContent).toContain('Ничего не найдено');
    });

    expect(root.querySelector('[role="alert"]')).toBeNull();
});

it('после ошибки позволяет повторить запрос', async () => {
    search.mockRejectedValueOnce(new Error('Ошибка сети'));
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 });

    history.replaceState(null, '', '/search?q=велосипед');
    render(root, <SearchPage />);

    await vi.waitFor(() => {
        expect(root.querySelector('[role="alert"]')?.textContent)
            .toContain('Не удалось загрузить объявления');
    });

    root.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();

    await vi.waitFor(() => {
        expect(root.textContent).toContain('Ничего не найдено');
    });

    expect(search).toHaveBeenCalledTimes(2);
});

it('передаёт фильтры в API и сохраняет их в ссылках между страницами', async () => {
    const params = new URLSearchParams({
        q: 'велосипед',
        category_id: '14',
        city: 'Москва',
        price_min: '5000',
        price_max: '20000',
        has_delivery: 'true',
        page: '2',
    });

    history.replaceState(null, '', `/search?${params}`);
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 24 });

    render(root, <SearchPage />);

    await vi.waitFor(() => {
        expect(root.querySelector('.search-page__pages a')).not.toBeNull();
    });

    expect(search).toHaveBeenCalledWith({
        q: 'велосипед',
        limit: 24,
        offset: 24,
        filters: {
            category_id: 14,
            city: 'Москва',
            price_min: '5000',
            price_max: '20000',
            has_delivery: true,
        },
    });

    const previous = root.querySelector<HTMLAnchorElement>('.search-page__pages a')!;
    expect(previous.textContent).toBe('Назад');

    params.delete('page');
    expect(new URL(previous.href).searchParams.toString()).toBe(params.toString());
});

it('снимает диапазон цены целиком и возвращается на первую страницу с остальными условиями', async () => {
    history.replaceState(
        null,
        '',
        '/search?q=велосипед&city=Москва&price_min=5000&price_max=20000&sort=price_asc&page=2',
    );
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 24 });

    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    try {
        render(root, <SearchPage />);

        await vi.waitFor(() => {
            expect(root.textContent).toContain('На этой странице объявлений нет.');
        });

        root.querySelector<HTMLButtonElement>('button[aria-label^="Убрать: Цена"]')!.click();

        expect(Object.fromEntries(new URLSearchParams(location.search))).toEqual({
            q: 'велосипед',
            city: 'Москва',
            sort: 'price_asc',
        });
    } finally {
        scroll.mockRestore();
    }
});

it.each([
    ['100', '0', {}],
    ['-1', '20', {}],
    ['abc', '', {}],
    ['1.234', '', {}],
    ['', '10000000000', {}],
    ['0', '0', { price_min: '0', price_max: '0' }],
    ['', '10,50', { price_max: '10.50' }],
])('проверяет границы цены из URL: %s / %s', (min, max, prices) => {
    const params = new URLSearchParams({
        city: 'Москва',
        price_min: min,
        price_max: max,
    });
    history.replaceState(null, '', `/search?${params}`);
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 });

    render(root, <SearchPage />);

    expect(search).toHaveBeenCalledWith({
        q: '',
        limit: 24,
        offset: 0,
        filters: { city: 'Москва', ...prices },
    });
});

it('показывает загрузку вместо старой выдачи при смене фильтра', async () => {
    search.mockResolvedValueOnce({
        items: [{
            id: 7,
            title: 'Горный велосипед',
            price: '15000.00',
            image_url: null,
            city: 'Москва',
            has_delivery: false,
            created_at: '2026-11-01T10:00:00Z',
        }],
        total: 25,
        limit: 24,
        offset: 0,
    });
    search.mockImplementationOnce(() => new Promise(() => {}));

    history.replaceState(null, '', '/search?city=Москва');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('a[href="/listing/7"]')).not.toBeNull());

    history.replaceState(null, '', '/search?city=Тула');
    render(root, <SearchPage />);

    await vi.waitFor(() => expect(root.querySelector('[role="status"]')).not.toBeNull());
    expect(root.querySelector('a[href="/listing/7"]')).toBeNull();
    expect(root.querySelector('.search-page__count')).toBeNull();
    expect(root.querySelector('.search-page__pages')).toBeNull();
    expect(search).toHaveBeenLastCalledWith({
        q: '',
        limit: 24,
        offset: 0,
        filters: { city: 'Тула' },
    });
});

it('закрывает панель фильтров при переходе по истории браузера', async () => {
    const dialog = HTMLDialogElement.prototype;
    const { showModal, close } = dialog;
    Object.assign(dialog, { showModal: vi.fn(), close: vi.fn() });
    search.mockResolvedValue({ items: [], total: 0, limit: 24, offset: 0 });

    try {
        history.replaceState(null, '', '/search?city=Тула');
        render(root, <SearchPage />);
        root.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click();
        render(root, <SearchPage />);
        await vi.waitFor(() => {
            expect(root.querySelector<HTMLInputElement>('dialog input[name="city"]')?.value).toBe('Тула');
        });

        history.replaceState(null, '', '/search?city=Москва');
        render(root, <SearchPage />);
        window.dispatchEvent(new PopStateEvent('popstate'));

        await vi.waitFor(() => expect(root.querySelector('dialog')).toBeNull());
        root.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click();
        render(root, <SearchPage />);
        await vi.waitFor(() => {
            expect(root.querySelector<HTMLInputElement>('dialog input[name="city"]')?.value).toBe('Москва');
        });
    } finally {
        render(root, null);
        Object.assign(dialog, { showModal, close });
    }

});

afterEach(() => {
    render(root, null);
    vi.restoreAllMocks();
});

it.each([true, false])('выдача при price_sort_enabled=%s показывает кнопку фильтров без переключателя сортировки', async enabled => {
    settings.mockReturnValue({ max_query_length: null, price_sort_enabled: enabled });
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 });

    history.replaceState(null, '', '/search?q=велосипед');
    render(root, <SearchPage />);

    await vi.waitFor(() => {
        expect(root.querySelector('.search-page__count')).not.toBeNull();
    });

    const button = root.querySelector('.search-filters button[aria-haspopup="dialog"]');
    expect(button?.textContent).toContain('Все фильтры');
    expect(root.querySelector('#search-sort')).toBeNull();
});

it('ссылка с price_desc при выключенном флаге сбрасывается без запроса с сортировкой', async () => {
    settings.mockReturnValue({ max_query_length: null, price_sort_enabled: false });
    search.mockResolvedValue({ items: [], total: 0, limit: 24, offset: 0 });
    history.replaceState(null, '', '/search?q=велосипед&city=Тула&sort=price_desc&page=3');
    render(root, <SearchPage />);
    expect(Object.fromEntries(new URLSearchParams(location.search))).toEqual({ q: 'велосипед', city: 'Тула' });
    expect(search).not.toHaveBeenCalled();

    render(root, <SearchPage />); // роутер перерисовал страницу по новому URL
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(1));
    expect(search).toHaveBeenCalledWith(expect.objectContaining({
        q: 'велосипед',
        offset: 0,
        filters: { city: 'Тула' },
    }));
    expect(root.querySelector('.search-page__notice')?.textContent)
        .toBe('Сортировка по цене сейчас недоступна — показываем сначала новые.');
});

it('при недоступных настройках отправляет выбранную сортировку и сохраняет ссылку', async () => {
    settings.mockReturnValue(null);
    search.mockResolvedValue({ items: [], total: 0, limit: 24, offset: 0 });
    history.replaceState(null, '', '/search?sort=price_asc&page=3');
    render(root, <SearchPage />);

    expect(search).toHaveBeenCalledWith(expect.objectContaining({ offset: 48, filters: { sort: 'price_asc' } }));
    expect(location.search).toBe('?sort=price_asc&page=3');
    expect(history.state).toBeNull();
});

it('флаг включён — price_asc уходит в API', async () => {
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 });
    history.replaceState(null, '', '/search?sort=price_asc');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(search).toHaveBeenCalledWith(expect.objectContaining({ filters: { sort: 'price_asc' } })));
});

it('403 price sorting disabled сбрасывает сортировку даже до загрузки настроек', async () => {
    settings.mockReturnValue(null);
    search.mockRejectedValueOnce(new ApiError(403, { reason: 'price sorting disabled' }));
    history.replaceState(null, '', '/search?q=стол&sort=price_asc');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(location.search).toBe('?q=%D1%81%D1%82%D0%BE%D0%BB'));
    expect(history.state).toEqual({ priceSortReset: true });
    expect(refreshSearchSettings).toHaveBeenCalled();
});

it('403 с другой причиной — обычная ошибка с повтором, URL не меняется', async () => {
    search.mockRejectedValueOnce(new ApiError(403, { reason: 'forbidden' }));
    history.replaceState(null, '', '/search?sort=price_asc');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('[role="alert"] button')).not.toBeNull());
    expect(location.search).toBe('?sort=price_asc');
});

it.each([null, 50])('400 q при неизвестном или устаревшем лимите %s', async limit => {
    settings.mockReturnValue({ max_query_length: limit, price_sort_enabled: true });
    search.mockRejectedValueOnce(new ApiError(400, { field: 'q', reason: 'search query too long' }));
    history.replaceState(null, '', '/search?q=очень+длинный');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')?.textContent)
        .toBe('Запрос слишком длинный — сократите его.'));
    expect(root.querySelector('[role="alert"] button')).toBeNull();
    expect(refreshSearchSettings).toHaveBeenCalled();
});

it('после 400 q повторяет поиск, когда лимит вырос', async () => {
    settings.mockReturnValue({ max_query_length: null, price_sort_enabled: true });
    search.mockRejectedValueOnce(new ApiError(400, { field: 'q', reason: 'search query too long' }));
    search.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 });
    history.replaceState(null, '', '/search?q=очень+длинный');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')).not.toBeNull());

    settings.mockReturnValue({ max_query_length: 5, price_sort_enabled: true });
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')?.textContent)
        .toBe('Запрос слишком длинный — сократите его до 5 символов.'));
    expect(search).toHaveBeenCalledTimes(1);

    settings.mockReturnValue({ max_query_length: 50, price_sort_enabled: true });
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(root.textContent).toContain('Ничего не найдено'));
    expect(root.querySelector('[role="alert"]')).toBeNull();
});

it('подтверждённый запрет сортировки убирает её из ссылки и ищет с первой страницы', async () => {
    settings.mockReturnValue(null);
    search.mockResolvedValue({ items: [], total: 0, limit: 24, offset: 0 });
    history.replaceState(null, '', '/search?q=стол&city=Тула&sort=price_asc&page=3');
    const length = history.length;
    render(root, <SearchPage />);
    expect(search).toHaveBeenCalledWith({ q: 'стол', limit: 24, offset: 48, filters: { city: 'Тула', sort: 'price_asc' } });

    settings.mockReturnValue({ max_query_length: null, price_sort_enabled: false });
    render(root, <SearchPage />);
    expect(history.length).toBe(length);
    expect(history.state).toEqual({ priceSortReset: true });
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    expect(search).toHaveBeenLastCalledWith({ q: 'стол', limit: 24, offset: 0, filters: { city: 'Тула' } });
});

it('снижение лимита скрывает текущую выдачу и пагинацию без отправки запрещённого запроса', async () => {
    settings.mockReturnValue({ max_query_length: 30, price_sort_enabled: true });
    search.mockResolvedValueOnce({
        items: [{
            id: 7, title: 'Велосипед', price: '1000.00', image_url: null,
            city: 'Москва', has_delivery: false, created_at: '2026-11-01T10:00:00Z',
        }],
        total: 50,
        limit: 24,
        offset: 0,
    });
    history.replaceState(null, '', '/search?q=велосипед');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('a[href="/listing/7"]')).not.toBeNull());
    expect(root.querySelector('.search-page__pages')).not.toBeNull();

    settings.mockReturnValue({ max_query_length: 3, price_sort_enabled: true });
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')?.textContent)
        .toBe('Запрос слишком длинный — сократите его до 3 символов.'));
    expect(root.querySelector('a[href="/listing/7"]')).toBeNull();
    expect(root.querySelector('.search-page__pages')).toBeNull();
    expect(search).toHaveBeenCalledTimes(1);
});

it('ответ на запрос со старым лимитом не заменяет сообщение о новом лимите', async () => {
    settings.mockReturnValue({ max_query_length: 30, price_sort_enabled: true });
    let answer!: (value: Awaited<ReturnType<typeof searchListings>>) => void;
    search.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    history.replaceState(null, '', '/search?q=велосипед');
    render(root, <SearchPage />);

    settings.mockReturnValue({ max_query_length: 3, price_sort_enabled: true });
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')).not.toBeNull());

    answer({ items: [], total: 0, limit: 24, offset: 0 });
    await Promise.resolve();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('до 3 символов');
    expect(search).toHaveBeenCalledTimes(1);
});

it.each([
    new ApiError(403, { reason: 'price sorting disabled' }),
    new ApiError(400, { field: 'q', reason: 'search query too long' }),
])('после ухода со страницы устаревшая ошибка %s не меняет URL и настройки', async error => {
    let reject!: (error: unknown) => void;
    search.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    history.replaceState(null, '', '/search?q=стол&sort=price_asc');
    render(root, <SearchPage />);
    render(root, null);
    history.replaceState(null, '', '/categories');
    reject(error);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(location.pathname).toBe('/categories');
    expect(history.state).toBeNull();
    expect(refreshSearchSettings).not.toHaveBeenCalled();
});

it('400 другого поля оставляет обычную ошибку с повтором', async () => {
    search.mockRejectedValueOnce(new ApiError(400, { field: 'city', reason: 'invalid city' }));
    history.replaceState(null, '', '/search?q=стол');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('[role="alert"] button')).not.toBeNull());
    expect(refreshSearchSettings).not.toHaveBeenCalled();
});

it.each([
    new ApiError(403, { reason: 'price sorting disabled' }),
    new ApiError(400, { field: 'q', reason: 'search query too long' }),
])('поздняя ошибка %s не влияет на новый URL до размонтирования поиска', async error => {
    let reject!: (error: unknown) => void;
    search.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    history.replaceState(null, '', '/search?q=стол&sort=price_asc');
    render(root, <SearchPage />);
    history.replaceState({ destination: true }, '', '/categories?sort=price_desc&page=2');
    reject(error);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(location.pathname + location.search).toBe('/categories?sort=price_desc&page=2');
    expect(history.state).toEqual({ destination: true });
    expect(refreshSearchSettings).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')).toBeNull();
});

it('смена флага на прежней странице во время загрузки нового маршрута не меняет новый URL', async () => {
    search.mockResolvedValue({ items: [], total: 0, limit: 24, offset: 0 });
    history.replaceState(null, '', '/search?sort=price_asc');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('.search-page__count')).not.toBeNull());
    history.replaceState(null, '', '/categories?sort=price_desc&page=2');
    settings.mockReturnValue({ max_query_length: null, price_sort_enabled: false });
    render(root, <SearchPage />);
    expect(location.pathname + location.search).toBe('/categories?sort=price_desc&page=2');
    expect(history.state).toBeNull();
});

it('флаг выключили на открытой странице с price_desc — сброс', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    search.mockResolvedValue({ items: [], total: 0, limit: 24, offset: 0 });
    history.replaceState(null, '', '/search?q=стол&sort=price_desc');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(1));

    settings.mockReturnValue({ max_query_length: null, price_sort_enabled: false });
    render(root, <SearchPage />);
    expect(location.search).toBe('?q=%D1%81%D1%82%D0%BE%D0%BB');
    expect(history.state).toEqual({ priceSortReset: true });
});

it('отправляет мобильную форму поиска через навигацию без перезагрузки', async () => {
    search.mockResolvedValue({ items: [], total: 0, limit: 24, offset: 0 });

    history.replaceState(null, '', '/search');
    render(root, <SearchPage />);

    const form = root.querySelector('.search-page__form') as HTMLFormElement;
    (form.elements.namedItem('q') as HTMLInputElement).value = ' велосипед ';
    const event = new Event('submit', { cancelable: true, bubbles: true });
    form.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(new URLSearchParams(location.search).get('q')).toBe('велосипед');
});

it.each([
    '/',
    '/search?q=велосипед&city=Москва&has_delivery=true&page=2',
])('закрытие фильтров возвращает на исходный адрес %s', async origin => {
    history.replaceState(null, '', origin);
    const originalUrl = location.href;

    openFilters();
    expect(filtersAreOpen()).toBe(true);

    const returned = new Promise<void>(resolve => {
        window.addEventListener('popstate', () => resolve(), { once: true });
    });

    closeFilters();
    await returned;

    expect(location.href).toBe(originalUrl);
});

it('на главной меняет адрес только после применения фильтров', async () => {
    const dialog = HTMLDialogElement.prototype;
    const { showModal, close } = dialog;
    Object.assign(dialog, { showModal: vi.fn(), close: vi.fn() });
    try {
        history.replaceState(null, '', '/');
        const originalUrl = location.href;
        render(root, <SearchFiltersButton />);
        const trigger = root.querySelector<HTMLButtonElement>('button')!;
        trigger.click();
        await vi.waitFor(() => expect(dialog.showModal).toHaveBeenCalled());
        expect(location.href).toBe(originalUrl);

        root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
        await vi.waitFor(() => expect(root.querySelector('dialog')).toBeNull());
        expect(location.href).toBe(originalUrl);
        expect(document.body.classList.contains('body--modal-open')).toBe(false);

        trigger.click();
        await vi.waitFor(() => expect(root.querySelector('dialog')).not.toBeNull());
        const city = root.querySelector<HTMLInputElement>('input[name="city"]')!;
        city.value = 'Тула';
        city.dispatchEvent(new Event('input'));
        await Promise.resolve();
        expect(location.href).toBe(originalUrl);
        expect(search).not.toHaveBeenCalled();

        root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
        expect(location.pathname).toBe('/search');
        expect(new URLSearchParams(location.search).get('city')).toBe('Тула');
    } finally {
        render(root, null);
        Object.assign(dialog, { showModal, close });
    }
});

it('объединяет совпадающие точки, пропускает отсутствующие и некорректные координаты', () => {
    const first = { ...bike, map_point: { lat: 0, lon: 0, source: 'listing' as const } };
    const second = { ...first, id: 8 };
    const third = { ...first, id: 9, map_point: { ...first.map_point, lon: 0.0001 } };
    const invalid = [NaN, 91, -95].map(lat => ({ ...first, map_point: { ...first.map_point, lat } }));
    expect(groupPoints([bike, first, third, second, ...invalid])).toEqual([
        { position: [0, 0], items: [first, second] },
        { position: [0, 0.0001], items: [third] },
    ]);
});

it('сохраняет выдачу, параметры и выбранную карточку группы при возврате на карту', async () => {
    const map_point = { lat: 55.75, lon: 37.61, source: 'city' as const };
    const items = [
        { ...bike, map_point, image_url: '/bike.jpg' },
        { ...bike, id: 8, title: 'Второй велосипед', is_free: true, map_point: { ...map_point, source: 'listing' as const } },
    ];
    search.mockResolvedValueOnce({ items, total: 26, limit: 24, offset: 24 });
    const url = '/search?q=bike&city=Moscow&price_min=100&sort=price_asc&page=2';
    history.replaceState({ routerPosition: 2 }, '', url);
    settings.mockReturnValueOnce(null);
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelectorAll('.product-card')).toHaveLength(2));
    render(root, <SearchPage />);
    root.querySelector<HTMLButtonElement>('.search-page__mode:last-child')!.click();
    await vi.waitFor(() => expect(root.querySelectorAll('.search-map__marker')).toHaveLength(1));
    expect(location.pathname + location.search).toBe(url + '&view=map');
    expect(root.querySelector('.search-page__page-link')?.getAttribute('href')).toContain('view=map');
    const marker = root.querySelector<HTMLElement>('.search-map__marker')!;
    expect(marker.textContent).toBe('2');
    marker.click();
    await vi.waitFor(() => expect(root.querySelector('.search-map__approx')?.textContent).toContain('центр города'));
    expect(root.querySelector('.search-map__photo')?.getAttribute('src')).toContain('/bike.jpg');
    expect(root.querySelector('.search-map__price')?.textContent).toContain('₽');
    root.querySelector<HTMLButtonElement>('.search-map__step:last-child')!.click();
    await vi.waitFor(() => expect(root.querySelector('.search-map__link')?.getAttribute('href')).toBe('/listing/8'));
    expect(root.querySelector('.search-map__approx')).toBeNull();
    expect(root.querySelector('.search-map__price')?.textContent).toBe('Даром');
    expect(history.state).toMatchObject({ routerPosition: 2, searchMap: { selected: 8, total: 26 } });

    render(root, null);
    const searchMap = { ...history.state.searchMap, center: [55.76, 37.62], zoom: 12 };
    history.replaceState({ ...history.state, searchMap }, '');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('.search-map__title')?.textContent).toBe('Второй велосипед'));
    expect(history.state.searchMap).toMatchObject({ center: searchMap.center, zoom: 12 });
    root.querySelector<HTMLButtonElement>('.search-page__mode:first-child')!.click();
    await vi.waitFor(() => expect(root.querySelectorAll('.product-card')).toHaveLength(2));
    expect(location.pathname + location.search).toBe(url);
    expect(search).toHaveBeenCalledTimes(1);
});

it('игнорирует сохранённую карту другого поиска и оставляет объявления без координат в списке', async () => {
    search.mockResolvedValueOnce({ items: [bike], total: 1, limit: 24, offset: 0 });
    history.replaceState({ searchMap: { url: '/search?q=old&view=map' } }, '', '/search?q=bike&view=map');
    render(root, <SearchPage />);
    await vi.waitFor(() => expect(root.querySelector('.search-map__empty')?.textContent).toContain('нет координат'));
    expect(root.querySelector('.search-map__marker')).toBeNull();
    root.querySelector<HTMLButtonElement>('.search-page__mode:first-child')!.click();
    await vi.waitFor(() => expect(root.querySelector('.product-card')?.textContent).toContain(bike.title));
    expect(search).toHaveBeenCalledTimes(1);
});
