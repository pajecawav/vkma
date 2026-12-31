# Markdown в документации: копирование, просмотр и `llms.txt`

Во всех трёх примерах **Copy** передаёт в буфер текст той же статьи, которую открывает **View**. Адрес в `llms.txt` зависит от сайта: Cloudflare ведёт сразу на Markdown, Next.js указывает обычный адрес статьи.

## Stripe

- На странице [Track a payment link](https://docs.stripe.com/payment-links/url-parameters) подсказка **Copy for LLM** говорит «Copy page as Markdown». В Chromium перехватили текст в момент события `copy` и сравнили с [ответом `.md`](https://docs.stripe.com/payment-links/url-parameters.md). Совпала вся статья с заголовком, ссылками и кодом, за исключением последнего перевода строки. Дополнительного промпта нет. После нажатия подпись на две секунды меняется на `Copied!`. Фактическую запись в системный буфер не проверяли.
- **View as Markdown** открывает тот же `.md` в новой вкладке. Внизу страницы стоит «LLM? [Read llms.txt](https://docs.stripe.com/llms.txt).»

## Cloudflare Workers

- На [странице руководства](https://developers.cloudflare.com/workers/get-started/guide/) две отдельные команды. [View as Markdown](https://github.com/cloudflare/cloudflare-docs/blob/4e015b4f6dab150ea2112447a088aefca4cd289c/src/components/ui/page-actions/PageActions.astro#L56-L87) открывает относительную ссылку `index.md` в новой вкладке. [Copy as Markdown](https://github.com/cloudflare/cloudflare-docs/blob/4e015b4f6dab150ea2112447a088aefca4cd289c/src/components/ui/page-actions/page-actions.client.ts#L21-L73) запрашивает тот же URL и передаёт `response.text()` в буфер как `text/plain`, без добавления ссылки или заголовка. Проверено по исходному коду.
- [Корневой `llms.txt`](https://developers.cloudflare.com/llms.txt) перечисляет продукты. В [индексе Workers](https://developers.cloudflare.com/workers/llms.txt) ссылка на руководство ведёт прямо на [тот же `index.md`](https://developers.cloudflare.com/workers/get-started/guide/index.md). По [документации Cloudflare](https://github.com/cloudflare/cloudflare-docs/blob/4e015b4f6dab150ea2112447a088aefca4cd289c/src/content/partials/style-guide/llms-txt.mdx), обычный URL с `Accept: text/markdown` возвращает такой же текст.

## Next.js

- На [Installation](https://nextjs.org/docs/app/getting-started/installation) кнопка **Copy page** копирует Markdown, **View Markdown** открывает [installation.md](https://nextjs.org/docs/app/getting-started/installation.md). В браузере строка, переданная в `clipboard.writeText`, полностью совпала с текстом ответа `.md`, включая YAML в начале. В нём уже есть `url` с обычным адресом статьи и `docs_index: /docs/llms.txt`.
- В [индексе документации](https://nextjs.org/docs/llms.txt) ссылка Installation ведёт на `/docs/app/getting-started/installation` без `.md`. [Корневой `llms.txt`](https://nextjs.org/llms.txt) поясняет, как получить Markdown: отправить `Accept: text/markdown` на обычный URL или дописать `.md` к пути.

## Предложение для vkma.dev

Читатель хочет передать агенту адрес конкретной статьи. Для этого достаточно обычной ссылки на её Markdown: адрес можно взять через контекстное меню или из новой вкладки. Отдельной кнопки копирования не будет.

- **Статья.** В [шапке статьи](./src/pages/%5B...slug%5D.astro) поставить «Открыть Markdown» / «View Markdown» справа от хлебных крошек. Если места мало, перенести ссылку целиком на следующую строку перед мобильным оглавлением. [Где крошек нет](./src/lib/navigation.ts), выровнять ссылку слева под заголовком. Пример: [Журнал событий моста](https://vkma.dev/bridge/tap/) → [bridge/tap.md](https://vkma.dev/bridge/tap.md). В Chromium файл открылся как текст с исходным YAML и примерами кода.
- **Футер статьи.** Под «Назад / Далее» или после текста, если соседних страниц нет: «Для LLM: [llms.txt](https://vkma.dev/llms.txt) — оглавление · [llms-full.txt](https://vkma.dev/llms-full.txt) — все страницы». В английской версии — «For LLMs: [llms.txt](https://vkma.dev/en/llms.txt) — index · [llms-full.txt](https://vkma.dev/en/llms-full.txt) — all pages». Оглавление позволяет выбрать нужные страницы, полный файл пригодится для загрузки всей документации на одном языке.
- **Обнаружение.** В [шаблоне HTML](./src/layouts/Base.astro) объявить для каждой статьи `<link rel="alternate" type="text/markdown" href="…">` с тем же адресом. Это подсказка для клиентов, которые читают `<head>`. Обычные ссылки в теле документа останутся доступны без JavaScript. Исключить служебные подписи из Pagefind и печати.
- **Границы.** Сохранить [текущую генерацию](./scripts/ai-endpoints.mjs) и [контракт файлов](./tests/ai-endpoints.test.ts): `/` → `/index.md`, `/en/` → `/en.md`, для 404 Markdown нет. При внедрении проверить совпадение адресов в шапке и `<head>` с файлами сборки для обеих локалей.
