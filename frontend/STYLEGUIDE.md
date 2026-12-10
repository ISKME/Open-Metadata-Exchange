# Frontend style guide

The rules the frontend of OME follows, and the guides of the frameworks they come from. Most of
them are checked by a tool. The end-to-end tests run on every pull request that changes
`frontend/`, lint, typecheck and the unit tests on every pull request to `main`.

## Stack

| Part                 | Library                                  | Its guide                                                                                                                           |
| -------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| UI                   | React 19                                 | [Rules of React](https://react.dev/reference/rules)                                                                                 |
| Language             | TypeScript, `strict`                     | [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/)                                                                |
| Components and theme | Material UI 9                            | [The `sx` prop](https://mui.com/system/getting-started/the-sx-prop/), [theming](https://mui.com/material-ui/customization/theming/) |
| Data from the API    | TanStack Query 5                         | [Query keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)                                              |
| Routes               | React Router                             | [Routing](https://reactrouter.com/start/data/routing)                                                                               |
| Build                | Vite                                     | [Building for production](https://vite.dev/guide/build)                                                                             |
| Tests                | Vitest, Testing Library, Playwright, axe | [Guiding principles](https://testing-library.com/docs/guiding-principles)                                                           |

## Layers

The code in `src/` follows [Feature-Sliced Design](https://feature-sliced.design/). A layer only
imports from the layers below it, and a slice (one page, widget, feature or entity) does not import
another slice of its own layer. ESLint checks both outside the tests.

| Layer      | Holds                                                | Example                                              |
| ---------- | ---------------------------------------------------- | ---------------------------------------------------- |
| `app`      | Start, router, layout, providers                     | `app/router.tsx`, `app/layout/AppLayout.tsx`         |
| `pages`    | One folder per route                                 | `pages/Search`, `pages/Resource`                     |
| `widgets`  | Larger blocks that several pages share               | `widgets/ResourceList`                               |
| `features` | One action of a user, with its API call              | `features/SaveResource`, `features/SubscribeChannel` |
| `entities` | The things of OME and how they look                  | `entities/channel`, `entities/resource`              |
| `shared`   | Without knowledge of OME: UI, theme, helpers, config | `shared/ui/Button`, `shared/theme/tokens.ts`         |
| `api`      | The client of the node API and its generated types   | `api/queryKeys.ts`, `api/schema.d.ts`                |

- A folder exposes its public parts through its `index.ts`. Import from there, with `@/`.
- Logic without React lives in pure functions next to the component (often in `model/`), so a unit
  test needs no browser.
- Data comes through a query hook of a feature or entity. Only `src/api` talks to the network (with
  `fetch`). ESLint blocks `fetch` and the other network globals elsewhere.
- The types of the API are generated from the OpenAPI of the node: `npm run api:types`.
- The state of a page that a link must keep (search, filters, sort, page) lives in its URL. Read and
  write it with `useUrlState`, with a parser and a path from `shared/config/routes`.

## Code style

- **Format:** Prettier, single quotes, 120 characters a line (`npm run format:check`).
- **Lint:** ESLint with `typescript-eslint` strict, `@eslint-react`, `react-hooks`, `jsx-a11y` and
  `import-x` (`npm run lint:ts`). Import order is checked too.
- **Names:** components and types in PascalCase, variables and functions in camelCase, constants
  in UPPER_CASE. A name says what a thing is, so most code needs no comment.
- **Types:** `strict` TypeScript (`npm run typecheck`). Type imports with `import type`. No `any`.
- **Comments:** only a reason the code cannot show, a warning or a link. Never what the code does,
  and never the history of a change.

## Styling

- Style with the `sx` prop and the theme. ESLint blocks the `style` prop.
- Colours, spacing, sizes and motion come from `shared/theme/tokens.ts`. ESLint blocks a colour
  literal anywhere else.
- Build with the components in `shared/ui` (`Button`, `AppLink`, `ExternalLink`, `SearchField`,
  `ListRow`...) before writing a new one. `npm start` shows them all on `/dev/components`.
- Logical properties (`marginInline`, `insetBlockEnd`) in place of left, right, top and bottom.
- Inside a CMS page the styles only apply in the element of OME, and the class names start with
  `ome-`.

## Accessibility

The target is WCAG 2.2 level AA, see the accessibility statement on `/accessibility`.

- The right element for each job: a link goes somewhere, a button does something, a field has a
  `<label>` and never only a placeholder. A list holds only list items.
- Each page has one `h1` and headings in order. The app on its own has `header`, `nav`, `main` and
  `footer`, and a link to skip to the content.
- Every control works with a keyboard and has a visible focus ring (`focusRing` in the theme).
- An icon without text has a name for a screen reader. A decorative image has `alt=""`.
- Motion follows `prefers-reduced-motion`.
- Loading, empty and error states are part of every page, with a way to retry. A list query shows
  them with `QueryStates`, and the count of a list is a `StatusLine` that the page focuses after a
  change.

## Tests

- **Unit (Vitest and Testing Library):** pure logic, and components through their role and name,
  as a user finds them (`npm run unit`).
- **End to end (Playwright):** the flows on a desktop and a phone, the app as a node serves it,
  and inside a CMS page with a strict CSP (`npm run e2e`). The API answers from recordings, so the
  tests need no node.
- **Quality:** every page in every state at 320, 768 and 1024 px wide, with no axe violations, no
  sideways scrolling and only list items in lists (`e2e/quality.spec.ts`).
- **Performance:** Lighthouse CI against a budget of LCP under 2.5 s, CLS under 0.1 and total
  blocking time under 200 ms (`npm run lighthouse`).
- Changed behaviour gets a test in the same pull request.
- Unit tests share their helpers in `shared/testing` (`renderRoutes`, `mockQuery`, `mockApi`), and
  the end-to-end tests in `e2e/support`.
