# bloodyagent design system

Status: the tokens here are still used. The gallery and the components of the first window are gone; the next window and its rules live in `design/kit`.

Native AppKit from Blood only. `ui/tokens.blood` is the single source of colour,
type, spacing, radius, stroke, elevation, motion and material. `ui/components.blood`
is the only file that turns tokens into views. Every other `ui/*.blood` file
composes semantic components; `ui/design_tests.blood` enforces that boundary and
checks contrast in every variant.

## Variants

`tokens_for(Variants { dark, increased_contrast, reduce_transparency, reduce_motion, glass_available, force_fallback })`

- **Light / Dark** follow the system appearance.
- **Increased contrast** deepens text, strengthens borders and makes glass backing more opaque.
- **Reduced transparency** replaces glass with opaque solid surfaces (`MaterialKind.solid`).
- **Reduced motion** sets motion durations to zero and removes easing.
- The main window polls appearance and accessibility settings twice a second; the
  notch panel polls once a second and rebuilds live. `BLOODYAGENT_GLASS=off` forces
  the NSVisualEffectView fallback; `BLOODYAGENT_GLASS=solid` or `BLOODYAGENT_SOLID=1`
  forces solid surfaces.

## Token tables

### Colour (semantic)

| Group | Tokens | Light | Dark |
|---|---|---|---|
| `palette.surface` | `canvas`, `raised`, `sunken`, `field`, `selected`, `code`, `glass_solid`, `scrim` | `#FFFFFF`, `#F7F7F5`, `#F0F0EE`, `#F4F4F2`, `#ECECE9`, 5.5% black, `#F7F7F5`, 32% black | `#151517`, `#1C1C1F`, `#1F1F23`, `#232326`, `#242427`, 6% white, `#1C1C1F`, 55% black |
| `palette.content` | `primary`, `secondary`, `tertiary`, `disabled`, `danger`, `success`, `on_bubble_user`, `on_glass*` | `#1B1B1D`, `#6E6E73`, `#737378`, `#9E9EA3`, `#C01C33`, `#147A48`, white | `#F2F2F7`, `#A3A3AA`, `#8A8A91`, `#666670`, `#FF6B7A`, `#59B77E`, `#17171A` |
| `palette.action` | `primary`, `primary_hover`, `primary_pressed`, `primary_disabled`, `primary_text` | `#D81E3C` (hover `#C61834`, pressed `#B0132D`), white | same accent, hover `#E62A45`, pressed `#C61834`, white |
| `palette.border` | `divider`, `subtle`, `control`, `strong`, `card`, `glass`, `focus` | 7% black, `#DBDBD6`, `#D1D1CC`, `#ADADA8`, `#E2E2DF`, 9% black, `#0E0E10` | 8% white, 8% white, 11% white, 22% white, 8% white, 14% white, `#FFFFFF` |
| `palette.status` | `danger/surface/border`, `success/surface/border` | `#C01C33` on `#FDECEF` | `#FF6B7A` on 14% red |
| `palette.glass` | `backing`, `primary_backing`, `solid_surface`, `border`, `tint_primary` | white 68%, `#B0132D` 92%, `#F7F7F5`, 9% black | `#101012` 72%, `#B0132D` 92%, `#1C1C1F`, 14% white |

`palette.avatar` holds the ten roster tones (red is Atlas only); `ui_avatar` is
the single avatar implementation and call site for avatar drawing.

### Type (`TextRole` → `type_style`)

| Role | Size / weight | Use |
|---|---|---|
| `display` | 20 semibold | Empty-state heading |
| `title` | 18 semibold | Sheet and notch headings |
| `heading` | 15.5 semibold | Inspector title, gallery headings |
| `body` | 15 regular | Messages, composer |
| `body_small` | 13.8 regular | Approval body, reply card |
| `callout` / `callout_strong` | 13 regular / semibold | Field text, card headings |
| `subhead` | 12.5 regular | Row previews, form labels |
| `row_title` | 14.5 medium | List row titles |
| `caption` / `caption_small` | 11.5 / 10.5 regular | Meta, timestamps |
| `overline` | 10 semibold | Section headers and field labels |
| `button` / `button_small` | 13 medium / 12 regular | Controls |
| `badge` | 10.5 medium | Badges |
| `code` / `code_label` | 12.5 mono / 9.5 medium | Code blocks |
| `toast`, `keycap`, `inspector_value` | 12 medium, 12 medium, 13.5 regular | Toast, shortcut, model values |

### Spacing, radius, stroke, elevation, motion, material

| Scale | Values |
|---|---|
| `space` | `hair 1`, `tiny 2`, `xs 4`, `sm 6`, `md 8`, `lg 12`, `xl 16`, `xxl 20`, `xxxl 24`, `huge 32` |
| `radius` | `xs 4`, `sm 6`, `md 8`, `lg 10`, `xl 12`, `control/field 10`, `card 16`, `bubble 18`, `pill 26`, `sheet 20`, `toast 18`, `window 16`, `sidebar/rail 10`, `row 14`, `palette 18`; `concentric(outer, inset)` = `outer - inset` |
| `stroke` | `hair 0.6`, `thin 0.7`, `control 0.8`, `card 0.8`, `divider 1`, `glass 0.8`, `focus 2.5` |
| `elevation` | `none`, `composer`, `toast`, `sheet`, `palette` (radius, alpha and colour tokens) |
| `motion` | `hover 120 ms`, `fast 160 ms`, `standard 220 ms`, `slow 320 ms`, `notch 185 ms`, `toast 5 s`; easing `smoothstep` (notch), `linear` when reduced |
| `material` | `kind: glass | effect | solid`; glass style regular (0), group spacing 4; effect materials: floating 6, sidebar 7, sheet 11, notch 13; within-window blend, active state |

## Components

`ui/components.blood`: text styles (`ui_text`, `ui_text_ink`, `ui_measure`),
`ui_button` / `ui_button_on_glass` / `ui_glass_button` (primary, secondary, quiet,
destructive, icon, icon primary), `ui_segmented`, `ui_switch`, `ui_checkbox`, `ui_field`,
`ui_text_area`, `ui_search_field`, `ui_composer`, `ui_list_row`, `ui_avatar` /
`ui_avatar_slot`, `ui_bubble` / `ui_rich_bubble`, `ui_code_block`, `ui_card`,
`ui_approval_card`, `ui_error_card`, `ui_decision_card`, `ui_line_item`,
`ui_badge`, `ui_empty_state`, `ui_toast`, `ui_inline_error`, `ui_menu_panel`,
`ui_sheet_surface`, `ui_palette_surface`, `ui_sidebar_surface`, `ui_tab_bar`,
`ui_section_header`, `ui_tooltip` / `ui_tooltip_bubble`, focus rings (`apply_focus`),
`ui_glass_surface`, `ui_glass_container`, fades, the notch/target controls, and the Full access sample interface (`ui_full_access_switch`, `ui_full_access_mark`, `ui_full_access_sheet`).

States: default, hover, pressed, focused, disabled and (buttons, composer, search)
loading; fields also have invalid. The app drives hover/pressed through button
hit overlays and keyboard focus through `apply_focus`, both token-coloured.

Every component is shown with every state in the developer gallery:

```sh
BLOODYAGENT_DEV=1 BLOODYAGENT_HOME=/tmp/test .build/new/bloodyagent chat \
  --dev-gallery --theme light --shot .build/ui/glass --name gallery-light.png
# add --theme dark, --contrast, --solid, --fallback, or omit --shot for a live window
```

## Liquid Glass

**Where:** sidebar, header pill and header controls, composer and send action,
inspector tab bar, sheet and search palette, menus (native `NSMenu` adopts
system Liquid Glass), toasts, and notch buttons. Neighbours sit in one
`NSGlassEffectContainerView` (`ui_glass_container`) so glass views batch and
merge without nesting. The transcript scrolls beneath the header and composer;
top/bottom token fades keep text from colliding with the window edge.

**Where not:** messages, bubbles, cards, approval cards, code blocks, fields
inside sheets, sidebar rows, and inspector content. These use solid semantic
surfaces. Never put a glass surface inside another glass surface; controls on a
glass sidebar use `ui_button_on_glass` / `Layer.glass` tokens instead.

Red is reserved for the primary action (Send, Approve, Create/Save, Start
control) and the small brand mark; other controls are neutral glass.

**Runtime fallback:** `NSGlassEffectView` / `NSGlassEffectContainerView` are
looked up by name on every build. If missing (macOS 15) or forced, glass becomes
`NSVisualEffectView` with the token material plus the same contrast backing;
with Reduce Transparency it becomes a solid token surface. The same backing
view sits inside every glass surface so text has a guaranteed background.

### Contrast measurements (WCAG, computed from tokens)

| Pair | Light | Dark | Light + contrast | Dark + contrast |
|---|---|---|---|---|
| `content.primary` on `surface.canvas` | 17.19 | 16.32 | 19.28 | 18.25 |
| `content.secondary` on `surface.canvas` | 5.08 | 7.28 | 11.17 | 11.45 |
| `action.primary_text` on `action.primary` | 5.03 | 5.03 | 5.87 | 5.87 |
| Glass worst case: `on_glass` (over backing over white or black) | 8.24 | 7.68 | 14.48 | 12.89 |
| Glass worst case: `on_glass_secondary` | 6.40 | 5.74 | 11.71 | 11.06 |
| Glass worst case: `on_glass_tertiary` | 5.46 | 5.01 | 10.11 | 10.33 |
| Glass worst case: `on_glass_danger` | 5.00 | 5.82 | 9.77 | 10.87 |
| Notch: text / secondary / tertiary / muted / error on card or row | ≥ 4.9 | ≥ 4.9 | ≥ 6 | ≥ 6 |

Worst case means the glass backing composited over pure black or pure white
content, computed with `over()` and `contrast_ratio()` in `ui/tokens.blood`;
`blood test` asserts all of these plus solid/notch pairs in every variant. Because
the opaque-ish token backing sits above the system glass material, the bound
holds for any system glass pixel in the sRGB range, so contrast does not depend
on which material macOS renders behind it.

## Full access (sample interface)

The Full access pieces live in `ui/components.blood` with sample state in
`ui_full_access_sheet` / `ui_full_access_switch` and the gallery section
"Full access". They follow the computers design: the switch reads
**Full access · no prompts**; turning it on opens one calm confirmation sheet
that lists what is included, chooses `1 hour` / `Until quit` / `Until off`,
shows limits (daily spend, per-call price, computers, steps, time — text fields
with a `none` hint) with the note that limits stop work and never ask, and has
a separate unticked **Include work started by others** checkbox (off by
default). The sheet's only accent fill is the primary "Turn on Full access"
button; no warning colour or side bar.

The constant mark is a quiet neutral chip (`lock.open.fill` + "Full access", or
an icon-only compact variant) for the notch, bot row and header, with one-click
off through its hit target (`<prefix>-off`). `ui_full_access_mark` and
`ui_full_access_switch` register their hit and focus keys; that is the small
interface for wiring.

**Not wired yet:** the real switch is intentionally absent from the chat window,
sidebar, header and notch. It appears only once the core exposes
`bloody access ... --json` in this tree. Until then everything above is rendered
in the developer gallery with sample state (`full_access_sample()`: off, 1 hour,
include others unticked).

## Do and don’t

**Do**
- Pick semantic tokens (`palette.surface.canvas`, `palette.content.secondary`, `space.xl`, `radius.card`, `motion.fast_ns`) and pass them through components.
- Use `concentric(outer, inset)` for surfaces nested inside a rounded parent.
- Keep content solid; let only floating chrome and primary actions use glass.
- Keep hover and focus states token-coloured and visible in both appearances.
- Test both `--theme light` and `--theme dark`, plus `--contrast`, `--solid` and `--fallback`.

**Don’t**
- Don’t write `ink(...)`, hex colours, `Mac.rgb`, font sizes, radii, durations or
  material ids outside `tokens.blood` and `components.blood`.
- Don’t use gradients, highlights or shadows to imitate glass; use the real
  system material and its fallback.
- Don’t place glass on glass or add tint to anything but a primary action.
- Don’t add a coloured vertical bar to the left of any card.
- Don’t redesign avatars; `ui_avatar` is the one avatar implementation.
- Don’t add a literal colour, size or radius to the notch geometry it replaces;
  its measured layout, 185 ms smoothstep motion and hit areas stay exact.
