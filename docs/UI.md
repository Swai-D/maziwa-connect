# UI guide

The interface is the Dason admin template (compiled CSS, icon fonts) plus the **BRELA Desk design system**,
taken from `Swai-D/brela-desk` (`public/assets/css/brela.css`). Class names are kept the same as in BRELA Desk
(`dx-*`, `tp-*`, `st-*`, `bd-*`, `cl-*`, `mw-*`, `cd-*`, `rp-*`, `pf-*`, `ib-*`, `cc-*`) so a page can be ported from
one project to the other without renaming. All of it lives in `public/assets/css/theme.css`. Domain-specific BRELA
parts (Doc Studio, template editor, registry import, case scenarios, wizard builder) were left out.

## Where things are

| Need | Use |
|---|---|
| Success / error message | `useToast()` from `components/ui/Feedback` (BRELA `toast()`) |
| "Are you sure?" | `useConfirm()` (BRELA `ask()`), `{ danger: true }` for deletes |
| Form in a dialog | `<Modal>` (BRELA `modal()`) |
| Number card | `<KpiCard>` (`dx-kpi`) |
| Empty list | `<EmptyState>` (`dx-empty`) |
| Row with a coloured stripe | `<ListRow>` (`dx-row`) |
| Person circle | `<Avatar name>` (colour from the name) |
| Delivery status / grade pill | `<StatusBadge>`, `<GradeBadge>`; colours in `lib/ui/status.ts` |
| Filters | `<Seg>` (`tp-seg`), `<SearchBox>` (`tp-search`) |
| Paging | `<Pager>` ("1–5 of 12", previous / next) |
| Page header | `<PageTitle title subtitle actions>` |
| Icon-only buttons | `btn btn-icon btn-light` (add `text-danger` for delete) |

## Behaviour copied from BRELA Desk

- Sidebar is an icon rail (`data-sidebar-size="sm"`) and folds back after every navigation.
- Topbar: centred search, notifications bell, user menu with initials avatar, Lock screen, Sign out.
- Screen locks after 15 minutes idle. The lock page asks for the password only and returns to the page you were on.
  The lock is a convenience for shared computers; the session cookie itself still lasts 8 hours.
- Login: Enter in the email box moves to the password, the error clears as you type, show/hide password.
- Times are shown in East Africa Time; "today" starts at midnight there.

## Brand colour (green)

- The template's blue primary is replaced by the Agrismart green in the last block of `theme.css`
  ("Agrismart green brand"): `--bs-primary` and friends, buttons, focus rings, checks, pills, progress, soft badges,
  and the dark topbar. Use `btn-primary`, `text-primary`, `bg-primary-subtle` as before; never hard-code a blue.
- Palette: `#009933` primary, `#007a29` hover, `#006622` pressed, `#00852c` navbar, `#0e3b2a` sign-in
  panel, `#e8f4ed` tint, `#fbf8f1` milk cream (sign-in pane). The primary green has about 3.7:1 contrast on white;
  use the darker green for small text on light backgrounds.
- Charts take their colours from `lib/ui/status.ts` (`primary` is the brand green) or the literal hex in the chart file.
- The sign-in and lock screens use `AuthShell` (`auth-*` classes in `theme.css`): form pane on the left, cow video and
  user stories on the right (hidden below 992px). Fonts there are Fraunces and Plus Jakarta Sans from Google Fonts,
  loaded only on those pages; system fonts are the fallback.

## Languages (English / Kiswahili)

- Text lives in `src/i18n/en.ts` (defines the shape) and `src/i18n/sw.ts` (must match it key for key).
- Server code: `const { t, locale } = await getT()` (`@/i18n/server`). Client code: `const t = useT()` (`@/i18n/client`).
- Values go in as `{name}`: `t("dashboard.morning", { name })`. Singular/plural are separate keys (`...One` / `...Many`).
- Which language is used: the `mc_lang` cookie (set by the EN | SW switch), then the user's saved language, then the browser's Accept-Language, then English. A new user starts with the organisation default.
- Tests fail if Swahili is missing a key, has different `{placeholders}`, or is an untranslated copy of the English.
- Add a language: add `xx.ts`, register it in `src/i18n/index.ts` (`LOCALES`, `dictionaries`, `LOCALE_NAMES`, `intlLocale`).
- Not translated on purpose: data typed by users (names, notes), API codes, and audit-log action codes. Receipts and statements are frozen in the language they were issued in (PR 7/8).
