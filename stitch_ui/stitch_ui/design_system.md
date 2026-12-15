---
name: "Botanical Herbarium — 校园标本馆设计系统"
description: "Warm archival parchment surfaces, deep botanical forest green primary, and classic academic serif-sans typography for the Campus Natural Science Specimen Museum Mini Program and Web Admin."
---

## Overview

The **Botanical Herbarium** design system brings the quiet authority of a university natural history archive into a modern WeChat Mini Program and Web Admin console. Designed for students, faculty, and museum curators, it balances editorial specimen storytelling with crisp operational clarity.

- **Brand Personality:** Scholarly, approachable, archival, and tactile.
- **Design Style:** Soft Archival Cards over warm parchment surfaces, pairing classical serif headlines for specimen names and Latin binomials with legible humanist sans-serif UI copy and tabular monospaced catalog numbers.
- **Theme Polarity:** Light-first (`#FBF9F4` warm parchment) for daylight museum browsing and admin workflows, with calibrated dark tokens available.

## Colors

The palette anchors on **Botanical Forest Green** (`#00462D` / `#1F5E43`) for primary actions and museum identity, paired with **Specimen Amber** (`#8C5000` / `#FEAC5A`) for featured highlights, hot specimens, and pending review indicators, set on **Warm Parchment** (`#FBF9F4`) surfaces.

- **Primary:** Deep forest botanical green for primary CTAs, active navigation tabs, and key metrics.
- **Secondary:** Warm specimen amber for highlights, category accents, and editorial tags.
- **Status Colors:** Semantic success, warning, and error tokens reserved strictly for reservation, borrowing, and inventory states.

```yaml
colors:
  accent: "#C27A2C"
  success: "#1B6E47"
  on-success: "#FFFFFF"
  success-container: "#D3F4E2"
  on-success-container: "#0A3D25"
  warning: "#8C5000"
  on-warning: "#FFFFFF"
  warning-container: "#FFDCBF"
  on-warning-container: "#4B2800"
  light:
    primary: "#00462D"
    on-primary: "#FFFFFF"
    primary-container: "#1F5E43"
    on-primary-container: "#96D5B3"
    secondary: "#8C5000"
    on-secondary: "#FFFFFF"
    secondary-container: "#FEAC5A"
    on-secondary-container: "#734100"
    tertiary: "#632B2C"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#7F4142"
    on-tertiary-container: "#FFB4B4"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FBF9F4"
    on-background: "#1B1C19"
    surface: "#FBF9F4"
    surface-dim: "#DBDAD5"
    surface-bright: "#FBF9F4"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F5F3EE"
    surface-container: "#F0EEE9"
    surface-container-high: "#EAE8E3"
    surface-container-highest: "#E4E2DD"
    on-surface: "#1B1C19"
    surface-variant: "#DBE5DD"
    on-surface-variant: "#404943"
    outline: "#707973"
    outline-variant: "#BFC9C1"
    inverse-surface: "#30312E"
    inverse-on-surface: "#F2F1EC"
    inverse-primary: "#95D4B2"
  dark:
    primary: "#95D4B2"
    on-primary: "#003824"
    primary-container: "#1F5E43"
    on-primary-container: "#96D5B3"
    secondary: "#FFB873"
    on-secondary: "#4B2800"
    secondary-container: "#935401"
    on-secondary-container: "#FFD9BA"
    tertiary: "#FFB3B2"
    on-tertiary: "#541F21"
    tertiary-container: "#7F4142"
    on-tertiary-container: "#FFB4B4"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#131411"
    on-background: "#E4E2DD"
    surface: "#131411"
    surface-dim: "#131411"
    surface-bright: "#393936"
    surface-container-lowest: "#0E0E0C"
    surface-container-low: "#1B1C19"
    surface-container: "#1F201D"
    surface-container-high: "#2A2A27"
    surface-container-highest: "#343532"
    on-surface: "#E4E2DD"
    surface-variant: "#404943"
    on-surface-variant: "#BFC9C1"
    outline: "#8A938C"
    outline-variant: "#404943"
    inverse-surface: "#E4E2DD"
    inverse-on-surface: "#30312E"
    inverse-primary: "#2C694E"
```

## Typography

Classic academic pairing combining **Playfair Display** for editorial headings and Latin binomials, **Noto Sans SC** for crisp Chinese and English UI body copy, and **Source Code Pro** for specimen catalog IDs (`SP-2026-0142`), reservation numbers, and tabular metrics.

```yaml
typography:
  display-lg:
    fontFamily: "Playfair Display"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Playfair Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Playfair Display"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Playfair Display"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Noto Sans SC"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Noto Sans SC"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Noto Sans SC"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Noto Sans SC"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Noto Sans SC"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Noto Sans SC"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Noto Sans SC"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Noto Sans SC"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Noto Sans SC"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0px
```

## Layout & Spacing

A **4px base grid** with generous editorial breathing room (`24px` section gaps on mobile, `32px` on desktop). Mobile Mini Program screens (`390px`) use `16px` horizontal page padding and a fixed bottom tab bar (`首页`, `标本馆`, `科普活动`, `我的`). Desktop Web Admin screens (`1280px+`) use a persistent `240px` left navigation sidebar and a 12-column fluid content grid with `24px` gutters.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 24px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering** (`surface` → `surface-container-low` → `surface-container-lowest`) paired with crisp `1px` `outline-variant` hairline borders. Heavy drop shadows are avoided; only floating bottom tab bars or sticky action docks use subtle ambient separation.

## Shapes

**Soft Archival Cards** use `16px` outer card corners (`lg`), `12px` inner media and button corners (`md`), and `9999px` pill chips (`full`) for specimen categories and status badges.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are calm, tactile, and restrained. Tab switches and filter chips respond immediately (`120ms`), while cards and drawers settle smoothly without bounce.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Scholarly yet welcoming, concise, and clear. Specimen cards show Chinese common name, Latin binomial in italic/serif where helpful, catalog ID, and collection category.
- **Action Labels:** Specific Chinese verb phrases (`立即预约参观`, `申请借用标本`, `立即报名`, `查看全部标本`), never generic `提交` or `确定`.
- **Numbers & Dates:** Dates use `YYYY-MM-DD` or `MM月DD日 HH:mm`, with `tabular-nums` on all counts, remaining slots, and catalog numbers.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
