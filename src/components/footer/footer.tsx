import './footer.scss';

const COLUMNS = [
    {
        title: 'Покупателям',
        href: '/categories',
        links: [
            ['Как купить', '/help/buy'],
            ['Безопасная сделка', '/help/safety'],
            ['Доставка', '/help/delivery'],
            ['Избранное', '/favorites'],
        ],
    },
    {
        title: 'Продавцам',
        href: '/profile/listings',
        links: [
            ['Разместить объявление', '/listing/new'],
            ['Правила размещения', '/help/rules'],
            ['Продвижение', '/help/promotion'],
        ],
    },
    {
        title: 'GoGET',
        href: '/',
        links: [
            ['О проекте', '/about'],
            ['Помощь', '/help'],
            ['Контакты', '/contacts'],
        ],
    },
];

export const Footer = () => (
    <footer class="footer">
        <div class="footer__top">
            <div class="footer__brand">
                <a href="/" data-link class="footer__logo">
                    <img class="footer__logo-image" src="/img/goget-mono.svg" alt="GoGET" width="89" height="40" />
                </a>
                <div data-link class="footer__tagline">Покупайте и продавайте рядом с домом — быстро и без посредников</div>
            </div>

            <nav class="footer__cols" aria-label="Меню в подвале">
                {COLUMNS.map(({ title, href, links }) => (
                    <div key={title} class="footer__col">
                        <h4 class="footer__heading"><a class="footer__text-link" href={href} data-link>{title}</a></h4>
                        {links.map(([label, path]) => (
                            <a key={path} href={path} data-link class="footer__link">{label}</a>
                        ))}
                    </div>
                ))}
            </nav>
        </div>

        <div class="footer__bottom">
            <div class="footer__text-link" data-link>© {new Date().getFullYear()} GoGET</div>
            <span class="footer__legal">
                <a href="/privacy" data-link class="footer__link footer__link--small">Политика конфиденциальности</a>
                <a href="/terms" data-link class="footer__link footer__link--small">Условия использования</a>
            </span>
        </div>
    </footer>
);
