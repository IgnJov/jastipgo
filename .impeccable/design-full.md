# Design System — JastipGo

## Visual World

**Option A — Boarding Pass & Travel Editorial** (approved Dribbble-referenced direction), optimized for both Desktop (`>= 960px`) and Mobile (`390px+`) layouts. Grounded in warm travel-paper neutrality, authoritative maritime teal headers, vermilion passport-stamp actions, and perforated boarding-pass ticket cards contrasted with Ready Indo local parcel cards.

## Colors

Source: `client/src/styles/tokens.css`

| Role | Token | Value | Usage |
|---|---|---|---|
| Paper Ground | `--bg-paper` | `#F8F6F1` | Page canvas & ticket cutout notch ground |
| Card Surface | `--bg-surface` | `#FFFFFF` | Boarding-pass cards, modals, calculator panel |
| Warm Inset | `--bg-tint` | `#F1EDE4` | Neutral badges, receipt preview strip |
| Structural Ink | `--ink-primary` | `#14212B` | Headings, primary copy, prices |
| Secondary Ink | `--ink-secondary` | `#465664` | Subtitles, metadata, notes |
| Brand Teal | `--brand-teal` | `#0F4C5C` | Top nav bar, active mode pill, flight route codes, Rekber shield |
| Primary CTA Stamp | `--accent-stamp` | `#D94E28` | Primary buttons (`Titip Sekarang`, `Bayar Rekber`, `Buka Jastip`) |
| Safe / Verified | `--status-emerald` | `#16653E` | `Rekber Aman`, `Bebas Bea Cukai`, `Dana Cair` |
| Pending DP | `--status-amber` | `#9A5506` | `DP 50% Ditahan`, `Perlu Pelunasan` |
| Customs / Error | `--status-crimson` | `#B42318` | `Melebihi Batas USD 500`, error alerts |
| Hairline Border | `--border-hairline` | `#DDD7C9` | Single-layer card elevation without ghost shadows |

## Typography

- **Display / Headings**: `Bricolage Grotesque` (600–800, `-0.025em` tracking, `text-wrap: balance`)
- **Body / UI**: `Source Sans 3` (400–700, 16px base, 1.5 line-height)
- **Tabular Data & Codes**: `JetBrains Mono` (`tabular-nums` for `Rp`, FX kurs, `NRT → CGK`, and `No. Resi`)

## Signature Components & Responsive Behavior

- **Boarding-Pass Ticket Card (`TripCard`)**: Desktop horizontal 2-zone card with vertical dashed perforation and top/bottom paper notch cutouts; Mobile (`<= 720px`) stacked vertical ticket with horizontal dashed perforation and left/right paper notches.
- **Navigation (`Navbar`)**: Maritime teal top bar on desktop; fixed 5-tab thumb-friendly **Mobile Bottom Navigation Bar** (`<= 860px`) with safe-area padding and live action count badges.
- **Modals**: Centered dialog on desktop (`max-width: 660px`); full-width slide-up bottom sheet on mobile (`<= 680px`).
- **Adaptive Timeline (`OrderTimeline`)**: 6 steps for `PO Handcarry` (including `Dibawa Pulang (Handcarry)` + DP 50% pelunasan warning) and 5 streamlined steps for `Ready Indo` (no flight step).
