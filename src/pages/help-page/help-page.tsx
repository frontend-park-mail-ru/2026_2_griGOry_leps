import { Breadcrumbs } from '@/components/breadcrumbs/breadcrumbs';
import { listingRules, privacyTerms } from '@/pages/terms-page/terms-page';

interface Topic {
    path: string;
    title: string;
    text: string;
    links: [string, string][];
}

export const topics: Topic[] = [
    {
        path: '/help/buy',
        title: 'Как купить',
        text: 'Найдите товар в каталоге и откройте объявление. Уточните детали у продавца в чате или добавьте товар в корзину и перейдите к оформлению заказа.',
        links: [['Каталог', '/categories'], ['Корзина', '/cart']],
    },
    {
        path: '/help/safety',
        title: 'Безопасная сделка',
        text: 'Обсуждайте условия в чате GoGET. Не сообщайте собеседнику коды из СМС и не переходите по присланным ссылкам для оплаты. При самовывозе проверьте товар до передачи денег.',
        links: [['Мои сообщения', '/profile/messages']],
    },
    {
        path: '/help/delivery',
        title: 'Доставка',
        text: 'В корзине указано, доступна ли доставка товара. При оформлении заказа выберите сохранённый адрес или добавьте новый. Если доступен только самовывоз, договоритесь о встрече с продавцом.',
        links: [['Мои адреса', '/profile/addresses'], ['Корзина', '/cart']],
    },
    {
        path: '/help/rules',
        title: 'Правила размещения',
        text: listingRules,
        links: [['Условия использования', '/terms'], ['Разместить объявление', '/listing/new']],
    },
    {
        path: '/help/promotion',
        title: 'Продвижение',
        text: 'Откройте своё активное объявление и нажмите «Продвинуть». Перед оплатой проверьте стоимость и срок продвижения. Если продвижение уже подключено, в объявлении указана дата его окончания.',
        links: [['Мои объявления', '/profile/listings']],
    },
    {
        path: '/about',
        title: 'О проекте',
        text: 'GoGET — площадка для покупки и продажи товаров рядом с домом. Здесь можно разместить объявление, сохранить интересные находки в избранном и обсудить покупку с продавцом.',
        links: [['Каталог', '/categories'], ['Контакты команды', '/contacts']],
    },
    {
        path: '/contacts',
        title: 'Контакты',
        text: 'Профили участников команды GoGET на GitHub',
        links: [
            ['Тимур Ведмецкий', 'https://github.com/v0rdYT'],
            ['Александр Юнцевич', 'https://github.com/impduckzzz'],
            ['Алиса Никитина', 'https://github.com/AlisaNikitinaa'],
            ['Максим Полтинин', 'https://github.com/reynyng'],
        ],
    },
    {
        path: '/privacy',
        title: 'Политика конфиденциальности',
        text: privacyTerms,
        links: [['Условия использования', '/terms']],
    },
];

export function HelpPage({ topic }: { topic?: Topic }) {
    const items = [{ label: 'Главная', href: '/' }, { label: 'Помощь', href: '/help' }];
    const links = topic ? topic.links : topics.map(({ title, path }) => [title, path]);
    return (
        <div class="terms-page">
            <Breadcrumbs items={topic ? [...items, { label: topic.title }] : [items[0], { label: 'Помощь' }]} />
            <article class="terms-page__content">
                <h1 class="terms-page__title">{topic?.title ?? 'Помощь'}</h1>
                {topic && <p class="terms-page__text">{topic.text}</p>}
                {links.map(([label, href]) => (
                    <p class="terms-page__text" key={href}>
                        <a href={href} data-link={href.startsWith('/') ? true : undefined}><u>{label}</u></a>
                    </p>
                ))}
            </article>
        </div>
    );
}
