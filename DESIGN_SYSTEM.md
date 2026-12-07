# CondoManager design system

Keep the emerald/neutral identity and Thai text readable. Extend existing components before adding a new abstraction or dependency.

## Tokens

`app/globals.css` owns light (`:root`) and dark (`.dark`) values; `tailwind.config.ts` exposes them. Dark remains the default, with the existing `next-themes` switch and persisted preference. Native controls follow `color-scheme`.

| Category | Rule |
| --- | --- |
| Color | Use background/foreground, surface/raised, card, popover, muted, border/input/ring, primary, success, warning, destructive, info. Status colors have foreground and muted pairs. Charts use chart-1…5/grid and `useChartTheme`. |
| Media | `media`, `media-foreground`, and `media-muted` keep image viewers dark and readable in either theme. Always pair media foreground **and hover foreground/background**. Overlays use `overlay/70`. |
| Fonts | Existing Noto Sans Thai/Inter stack. `heading-page`: 20/24px semibold; `heading-section`: 14/16px semibold. Body/control text: 14px desktop; text-entry controls: 16px mobile. Captions: 12px. Keep normal/relaxed line height for Thai; money uses `tabular`. |
| Spacing | Tailwind's existing 4px-based scale; 2px increments only for compact details. Card padding 16px/20px; page spacing stays in MainLayout. |
| Controls | `--control-height` 40px; compact 36px; table icon actions 32px. All become at least 44px below 768px or with a coarse pointer. Use minimum heights so wrapped labels can grow. |
| Shape | `rounded-md` controls; `rounded-xl` surfaces/dialogs; 1px semantic borders. Radii derive from `--radius`. |
| Shadow/layer | `shadow-card`, `shadow-raised`, `shadow-overlay` vary by theme. `z-navigation` 20, `z-dialog` 50, `z-floating` 60, `z-notification` 100. Keep portal ordering for nested dialogs. |
| Motion | `duration-control` 150ms, `duration-enter` 240ms, `duration-panel` 300ms. Reduced motion disables nonessential CSS motion; Recharts uses `useChartAnimation()` and follows preference changes. |

Tailwind's existing typography/spacing scale is the token scale; do not duplicate it in a second theme file. Use arbitrary values for genuinely data-dependent geometry, chart sizing, or viewport constraints.

## Components and states

- **Button:** default, destructive, info, warning, outline, secondary, ghost, link; sizes default/sm/lg/icon/icon-sm. Use explicit `type="button"` for actions inside forms and `type="submit"` for submission. Cancel uses a neutral variant. Preserve `asChild` for composition; use links for navigation.
- **Pending:** disable the action, set `aria-busy`, keep an understandable loading label and decorative spinner. Keep the original request state/handlers. Do not convey pending only through animation.
- **Fields:** TextField, SelectField, TextAreaField, or Field for custom controls. They associate labels, required state, hints, and errors. Input/Textarea and `fieldClass(error)` share `.control`; native controls used directly must also receive `aria-invalid` and error IDs. Native dropdowns remain native; use existing Radix Select for custom menus.
- **Focus/disabled/error:** visible 2px semantic focus ring, 2px offset; disabled controls cannot activate and use 50% opacity; invalid controls use destructive borders/rings with a textual error. Do not replace labels with placeholders.
- **Cards:** Card, Panel, and MetricCard share `surface-card`/`surface-padding`. Retain StatsCard compatibility. Avoid truncating important headings; allow action groups to wrap.
- **Dialogs:** use Modal/ConfirmationModal and their existing focus trap, return focus, Escape, pending-dismissal restrictions, and notification host. Give every dialog a title. Menus/popovers use the floating layer; calendars scroll within available viewport height and keep touch-sized days.
- **Tables:** DataTable owns pagination/loading/empty states and local horizontal scrolling. Specialized finance/report tables stay specialized but share borders, header surface, cell spacing, tabular numbers, and button actions. DataTable cells have a 96px minimum (144px first column) to prevent unreadably narrow text.
- **Navigation/feedback:** active navigation uses a marker plus `aria-current`. Selection toggles expose `aria-pressed`. Notifications retain polite/assertive announcements, persistent errors, timed success/info with pause on focus/hover, and placement inside the active dialog.
- **Uploads:** keep the native file input keyboard reachable; its visible label receives focus styling. Media thumbnails are keyboard actions. Loading/error media controls use the same media colors as the viewer.

## Verification and extension

Run `npm run typecheck`, `npm run build`, and `node --test --test-isolation=none tests` (Windows sandbox process isolation can reject the ordinary `npm test` runner). No new runtime dependency is required.

After a production build, run `node tests/ui-preview.cjs` and open `http://localhost:3101`. The fixture renders all real pages and shared primitives with simulated auth, queries, and actions. It uses the real theme provider and blocks production service boundaries; it is not a production route. The toolbar selects page/scenario/theme.

For automated browser checks, expose the bundled Playwright package through `NODE_PATH`, then run:

```powershell
node tests/design-system-browser.cjs after
node tests/design-system-interactions.cjs
node tests/design-system-contrast.cjs
```

Evidence lives under `review-artifacts/design-system/`, outside Next's build output. The matrix covers all 11 rendered pages, both themes, and 320/375/768/1280px widths. Interactions exercise simulated states and keyboard behavior; production auth-page hydration is checked separately. Live database/upload workflows, Safari/iOS, physical devices, and screen-reader output require separate testing. Do not present fixture checks as live end-to-end coverage.
