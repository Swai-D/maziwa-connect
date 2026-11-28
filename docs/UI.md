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
