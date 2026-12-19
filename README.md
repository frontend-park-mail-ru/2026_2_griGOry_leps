# 2026_2_griGOry_leps

Frontend-репозиторий проекта «Go&Get» команды «griGOry_leps» — маркетплейс объявлений (C2C).

## Ссылки

- [Доска задач (YouGile)](https://ru.yougile.com/team/82999ec3673c/GOSH4LEEPS)
- [Репозиторий бэкенда](https://github.com/go-park-mail-ru/2026_2_griGOry_leps)
- [Макеты в Figma](https://www.figma.com/design/azXAN6gTvGAovlElu3VP3b/GoGET-%25E2%2580%2594-Team-Workspace?node-id=0-1&p=f&t=7sQMYz0HqS3QT7iN-0)
- [Deploy](http://161.104.107.201:8001)

## Участники команды

1. [Тимур Ведмецкий](https://github.com/v0rdYT)
2. [Александр Юнцевич](https://github.com/impduckzzz)
3. [Алиса Никитина](https://github.com/AlisaNikitinaa)
4. [Максим Полтинин](https://github.com/reynyng)

## Менторы

- [Арсений](https://t.me/arseniksk) — _Backend_
- [Лёша](https://t.me/Valekirrr) — _Frontend_
- [Миша](https://t.me/mx1262) — _BD_
- [Даниил](https://t.me/Daniil_Sentery) — _UX/UI_

## Технологический стек

- **Язык:** TypeScript (ES-модули, без фреймворка)
- **Рендер:** собственный виртуальный DOM (пакет `goget-vdom`, `packages/vdom`), разметка компонентов на JSX — см. [Как устроен VDOM](#как-устроен-vdom)
- **Стили:** SCSS (препроцессор Sass) и PostCSS с autoprefixer (постпроцессор), именование классов по БЭМ — см. [Стили](#стили)
- **Сборка:** [Vite](https://vitejs.dev/)
- **Раздача собранного фронта:** [Express](https://expressjs.com/) (`server.js`)
- **Линтеры:** ESLint для кода, Stylelint для стилей
- **Тесты:** [Vitest](https://vitest.dev/) + jsdom
- **Документация кода:** [TypeDoc](https://typedoc.org/)

## Как работать с задачами

Все задачи, фронтовые и бэковые, ведутся на одной [доске в YouGile](https://ru.yougile.com/team/82999ec3673c/GOSH4LEEPS).

> [!IMPORTANT]
> Название ветки и Pull Request всегда содержат номер задачи (`GOS-###`) —
> это единственное, что связывает код с задачей на доске, так как задача
> и репозиторий живут в разных системах.

1. **Взять задачу.** На доске в YouGile выбрать задачу, назначить на себя, отметить, что взяли в работу

2. **Создать ветку** от `main` с именем `GOS-###`, где `###` — номер задачи:

   ```bash
   git checkout main && git pull
   git checkout -b GOS-12
   ```

3. **Закоммитить** по шаблону `<тип>: <описание>`, типы — в таблице ниже.
   Область в скобках после типа указывать необязательно:

   ```
   feat: добавить форму входа
   fix: не сбрасывать фокус при ошибке валидации
   refactor(router): вынести обработку ссылок в отдельный модуль
   ```

4. **Открыть Pull Request** в `main`, когда код готов к ревью.
   Заголовок — по шаблону `GOS-###: description`, например `GOS-12: Форма входа`.
   В описании PR — ссылка на задачу в YouGile

5. **Получить апрув** от тимлида/ментора

6. **Влить в `main`** через Merge, задачу в YouGile перевести в «Готово» вручную

## Типы коммитов

> [!NOTE]
> Коммиты ветки попадают в `main` как есть, поэтому от их качества зависит
> читаемость истории проекта. Сверху добавляется merge-коммит с названием Pull Request

| Тип | Когда используется |
|---|---|
| `feat` | новая функциональность |
| `fix` | исправление бага |
| `refactor` | код переписан, поведение не изменилось |
| `style` | форматирование и отступы, логика не тронута |
| `test` | тесты |
| `docs` | документация |
| `chore` | конфиги, зависимости, сборка, CI |

## Установка и запуск проекта

### Системные требования

- [Node.js](https://nodejs.org/) 20.11+ (LTS)
- npm (ставится вместе с Node.js)
- запущенный бэкенд (см. [README бэкенда](https://github.com/go-park-mail-ru/2026_2_griGOry_leps))

### Пошаговая инструкция

1. Клонируйте репозиторий:

   ```bash
   git clone https://github.com/frontend-park-mail-ru/2026_2_griGOry_leps.git
   cd 2026_2_griGOry_leps
   ```

2. Создайте локальный файл окружения:

   ```bash
   cp .env.example .env
   ```

   `VITE_API_URL` — адрес API бэкенда, по умолчанию `http://localhost:8080/api`.

3. Установите зависимости:

   ```bash
   npm install
   ```

4. Запустите dev-сервер:

   ```bash
   npm run dev
   ```

Приложение будет доступно на `http://localhost:5173`. Бэкенд должен быть запущен на `http://localhost:8080`, а в его `.env` — `FRONTEND_ORIGIN=http://localhost:5173`, иначе браузер заблокирует запросы по CORS.

### Сборка и запуск как на сервере

```bash
npm run build
npm start
```

Express раздаёт собранный фронт из `dist/` на `http://localhost:8001` (порт меняется переменной `PORT`). В этом режиме в `.env` бэкенда должно быть `FRONTEND_ORIGIN=http://localhost:8001`. Адрес API вшивается в сборку, поэтому после изменения `.env` нужно пересобрать проект.

### Автовыкатка фронтенда

После пуша в `main` GitHub Actions запускает линтеры, тесты и сборку.
Задача `deploy` передаёт ту же сборку на прод по SSH после успешных проверок.
Выкатки идут последовательно. Перед загрузкой workflow сверяет коммит с текущим `main`.

На сервере Express раздаёт `/home/ubuntu/frontend/dist`. Этот путь должен
быть ссылкой на `/opt/goget/frontend/current`, которая указывает на уже
проверенную сборку в `/opt/goget/frontend/releases/<SHA>`. Установите
приёмник релизов из проверенного коммита:

```bash
sudo install -D -o root -g root -m 0755 deploy/frontend/install-release.py \
    /opt/goget/frontend/bin/install-release.py
```

Используйте отдельного пользователя и SSH-ключ для автовыкатки фронта.
Для пользователя `goget-frontend-deploy` выдайте через `visudo` доступ к
установленному скрипту:

```sudoers
goget-frontend-deploy ALL=(root) NOPASSWD: /opt/goget/frontend/bin/install-release.py
```

В окружении GitHub Actions `production` ограничьте выкладки веткой `main`.
Задайте `DEPLOY_HOST`, `DEPLOY_USER` и `DEPLOY_KNOWN_HOSTS` в переменных
окружения, а `DEPLOY_SSH_KEY` сохраните как секрет окружения. В
`DEPLOY_KNOWN_HOSTS` укажите проверенный SSH-ключ хоста. При необходимости
укажите URL API в переменной репозитория `PRODUCTION_API_URL`. Значение
сборки по умолчанию соответствует текущему проду `http://goget.pw:8000/api`.

Приёмник сохраняет сборку в каталоге её коммита и атомарно переключает
`current`. Затем через локальный Express проверяет главную, прямую ссылку,
OnlineConf, service worker и JS-бандлы магазина и админки. Если проверка
не проходит, приёмник возвращает предыдущую ссылку и завершает выкладку
с ошибкой.

### Раздача через Nginx

На сервере нужен Nginx и include `/etc/nginx/goget/goget-api.conf`
из [инструкции бэкенда](https://github.com/go-park-mail-ru/2026_2_griGOry_leps/blob/main/deploy/backend/README.md#api-и-файлы-через-nginx).
Он направляет API и загруженные файлы в gateway.

Перед переводом сайта на HTTPS задайте переменную репозитория GitHub
Actions `PRODUCTION_API_URL=/api` и пересоберите фронтенд. Шаг сборки
берёт значение из **Settings → Secrets and variables → Actions → Variables**.
Тогда сайт и OnlineConf обращаются к API по HTTPS на том же домене. Со
старым адресом `http://goget.pw:8000/api` браузер заблокирует запросы
как mixed content.

Из чистого checkout проверенного коммита соберите и разместите фронтенд.
Переменная сборки задаёт относительный API для сайта и OnlineConf.

```bash
(
  set -e
  npm ci
  VITE_API_URL=/api npm run build
  test -s dist/index.html
  test -s dist/admin/index.html
  test -s dist/serv_work.js

  release=$(git rev-parse --short=12 HEAD)
  base=/opt/goget/frontend
  sudo install -d -m 0755 "$base/releases"
  if ! sudo test -d "$base/releases/$release"; then
    stage=$(sudo mktemp -d "$base/releases/.stage.XXXXXX")
    sudo cp -a dist/. "$stage/"
    sudo chown -R root:root "$stage"
    sudo chmod 0755 "$stage"
    sudo mv -T "$stage" "$base/releases/$release"
  fi
  sudo ln -sfn "$base/releases/$release" "$base/current.next"
  sudo mv -Tf "$base/current.next" "$base/current"
)
```

В Ubuntu/Debian при первом подключении сайта установите конфиг:

```bash
sudo install -m 0644 deploy/nginx/goget.conf /etc/nginx/sites-available/goget.conf
sudo ln -sfn /etc/nginx/sites-available/goget.conf /etc/nginx/sites-enabled/goget.conf
sudo nginx -t && sudo systemctl reload nginx
```

Если этот домен уже обслуживает действующий `server`, перенесите в него
`root`, `include` и правила `location`. Блок из репозитория слушает порт
80 и подходит для проверки раздачи до подключения HTTPS.

Проверьте главную, прямую ссылку на объявление и её обновление,
`/admin/`, `/serv_work.js`, `/api/health` и доступность загруженных фото.
Отсутствующие JS, CSS и картинки должны возвращать 404.
Для отката переключите `current` теми же двумя командами на каталог
предыдущего релиза из `/opt/goget/frontend/releases`.

### Скрипты

| Команда | Что делает |
|---|---|
| `npm run build:packages` | сборка npm-пакетов `packages/*` в `dist/` (запускается сама перед `dev`, `build`, `typecheck`, `test`, `lint`) |
| `npm run dev` | dev-сервер Vite с горячей перезагрузкой |
| `npm run build` | проверка типов и сборка в `dist/` |
| `npm run typecheck` | проверка типов приложения и тестов пакетов (`tsc`) |
| `npm start` | раздача `dist/` через Express |
| `npm run lint` | проверка кода ESLint |
| `npm run lint:fix` | автоисправление ошибок ESLint |
| `npm run lint:css` | проверка стилей Stylelint, в том числе нейминга по БЭМ |
| `npm run lint:css:fix` | автоисправление ошибок Stylelint |
| `npm test` | юнит-тесты (Vitest) |
| `npm run docs` | генерация документации в `docs/` |

## Стили

Стили пишутся на SCSS. При сборке Sass превращает их в CSS, затем PostCSS с autoprefixer дописывает браузерные префиксы по списку `browserslist` из `package.json`, поэтому префиксы вручную не пишем.

Правила:

- у каждого компонента и страницы свой `.scss` рядом с `.tsx`, в нём один блок с именем как у папки;
- классы только по БЭМ: `блок`, `блок__элемент`, `блок--модификатор`, `блок__элемент--модификатор`, слова через дефис;
- элементы не вкладываются друг в друга по имени: `card__title`, а не `card__head__title`;
- в селекторах компонентов нет тегов, id и `*` — нужному тегу даём класс-элемент;
- блок не стилизует другие блоки изнутри: если соседнему блоку нужен другой вид, у него появляется модификатор;
- цвета, отступы и шрифты берём из `src/shared/styles/_variables.scss` и `_mixins.scss`;
- теги стилизуются только в базовых стилях `src/app/styles`.

Сброс в `_reset.scss` обнуляет отступы у заголовков, абзацев и списков с классом, поэтому нужные отступы задаём в стилях элемента явно.

Правила проверяет `npm run lint:css` — локально и в CI.

## Пакеты

Переиспользуемый код вынесен в npm-пакеты в `packages/*` (npm workspaces). Приложение подключает их как обычные зависимости из `node_modules`, то есть собранный `dist`. Поэтому перед запуском пакеты собираются через `npm run build:packages`, и скрипты делают это сами.

| Пакет | Что внутри |
|---|---|
| `goget-vdom` | виртуальный DOM и JSX-рантайм |
| `goget-router` | роутер на History API: параметры, гарды, восстановление прокрутки |
| `goget-forms` | состояние валидации формы (`FormValidation`) |
| `goget-validators` | валидаторы полей с текстами ошибок |
| `goget-format` | форматирование цен, дат, рейтинга, склонения |
| `goget-toast` | хранилище всплывающих уведомлений |
| `goget-debounce` | `debounce` с отменой |
| `goget-logger` | логгер, который можно выключить |

Внутри `packages/` нельзя импортировать код приложения (`@/…`) — это проверяет ESLint. Публикация: `npm login`, затем `npm publish --workspaces --access public`.

## Как устроен VDOM

Страницы и компоненты описываются на JSX в файлах `.tsx`. JSX компилируется в вызовы `jsx()`
из `goget-vdom/jsx-runtime`, импорт подставляется в каждый `.tsx` автоматически
(`jsxImportSource` в `tsconfig.json` и `vite.config.js`).

```
packages/vdom/src/
  h.ts               виртуальные узлы: h(), Fragment
  jsx-runtime.ts     во что компилируется JSX, типы для JSX
  props.ts           атрибуты, свойства (value, checked) и обработчики событий
  render.ts          render(container, vnode): сравнение деревьев (diff) и точечные изменения DOM (patch)
  component.ts       Component<Props, State> — компонент с состоянием и setState
  vdom.test.tsx      юнит-тесты
```

- **Функциональный компонент** — функция от пропсов, состояния нет: `const Card = ({ title }: { title: string }) => <h3>{title}</h3>`.
- **Классовый компонент** — наследник `Component` с `state` и `setState()`. При `setState` перерисовывается
  только он сам. Есть `componentDidMount()` и `componentWillUnmount()` для подписок.
- **Списки** — передавайте `key`: `items.map((item) => <li key={item.id}>…</li>)`, тогда при перестановке
  элементы переиспользуются, а не создаются заново.
- **События** — `onClick`, `onInput`, `onSubmit` и т. д.; `onChange` у поля ввода срабатывает,
  когда пользователь закончил ввод и ушёл из поля (как нативное событие `change`).
- **Доступ к DOM-элементу** — `ref={(el) => { this.el = el; }}`.

Приложение рисуется одним деревом в `src/app/main.tsx`: `render(app, [<Header />, <main>{страница}</main>, <Footer />])`.
При переходе по страницам или входе/выходе пользователя VDOM меняет в DOM только отличия.
