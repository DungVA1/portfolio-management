# Portfolio Management UI

This is the visual system for the UI/UX Pro Max redesign. Functional and content decisions in PLAN.md remain authoritative.

## Direction

A calm financial dashboard: pale neutral canvas, white surfaces, navy navigation/actions, and restrained gold accents. Preserve the existing amber Sell and blue Buy chart semantics. Avoid marketing-page patterns, dark-only palettes, animated counters and decoration competing with financial data.

Source: UI/UX Pro Max `financial-dashboard` style match (light mode supported), `Financial Trust` typography guidance, and accessibility/responsive guidelines. Broad design-system searches returned marketing patterns and a dark-only direction; these do not fit this application. The explicit financial-dashboard match is the basis for this adaptation. Keep a local system sans-serif stack rather than adding a remote font dependency.

## Tokens and components

- Source: `web/src/lib/design-tokens.ts`, shared by Ant Design and CSS variables on the root HTML element.
- Background #f4f6f5; surface #fff; text #202d38; secondary #596776; navy #243d53; border #dce3e3.
- Card radius 16px; control radius 10px; 4/8px spacing rhythm; subtle surface shadows.
- Retain Ant Design for controls, tables, popups, confirmations and navigation. No new UI framework or dependencies.
- 1024px content shell on every page; 16px outer gutters. Card padding 24px desktop/18px mobile.
- Financial figures use tabular numbers. Preserve existing half-size units only on primary figures; supplementary/list currency units remain full size.

## Screen rules

- Header: quiet brand mark, clear active navigation, account/plan identity, flat flag language control. Two rows on small screens; hide redundant navigation icons there so both destinations stay visible without overflow.
- Home: gold/blue quote panels, two primary prices, secondary spread/update footer; explanations stay in info popups.
- Portfolio list: compact cards with an identifying asset icon, name/type/rename, record count and existing totals. Keep the whole-card link and independent edit/delete controls. On phones, move the record count below the name to preserve room for names and inline renaming.
- Details: borderless Back/name header; existing chart, marker, tooltip and transaction behavior stays unchanged. On narrow charts, reduce axis-label density and hide duplicate high/low point labels while retaining extrema markers and the complete textual readout.
- Banking: total label and amount remain inline under each currency heading, above the corresponding pie. Never combine currencies.
- Profile/plans: consistent surfaces and current-plan emphasis; plan comparison remains database driven and purchasing disabled.

## Accessibility and motion

Keyboard-visible focus, localized skip link, labelled icon controls, semantic navigation/sections, readable financial colors, responsive forms and internally scrolling desktop tables. Respect reduced motion. Keep compact desktop actions and existing form heights; avoid moving interactive targets on hover.

## Validation

Review Home, all three portfolio types, profile, plan comparison, forms, mobile navigation, long names, both languages and reduced motion. No new unit tests in this iteration per the user's budget preference; use existing checks and browser verification.

## Loading feedback

- Initial data and route/session loads use Ant skeletons matching summary cards, charts, records, forms or page structure. Never show fabricated financial values. Home quote and history server requests stream in independent Suspense regions.
- Partial refreshes keep existing data, DOM/focus and layout in place; show a delayed small circular spinner only in the affected region. Range changes preserve the previous chart while the new range loads. Save buttons show their own circular loading indicator.
- Invalidate only the affected portfolio resource. Renaming must not refetch chart history; deposits and crypto writes refresh their respective resource plus the cached overview. Unchanged overview cards retain their data and render identity.
- Loading feedback uses localized accessible status/busy labels and respects reduced-motion styling. Errors remain retryable; failed background refreshes do not discard previously loaded data.
