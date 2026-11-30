# Accessibility Settings Business Spec

## Business Overview

Accessibility settings let every signed-in user change how the platform looks without leaving the page they are on. The options are text size, high contrast, underlined links, reduced animation, a dyslexia-friendly font and grayscale. Each switch takes effect immediately, so the user sees the change on the page behind the panel and keeps whatever helps.

Many users never open browser or operating-system settings. A short list of plain switches in the account menu removes that barrier and supports WCAG 2.1 AA commitments that public-sector and enterprise customers often have.

A user opens their avatar menu, selects "Accessibility", turns on the switches they need and closes the panel. The choice stays in place on every page and after reloading.

## Who Uses It

- Users with low vision pick a larger text size and turn on high contrast to make lesson text, buttons and borders easier to read.
- Users with dyslexia switch to a dyslexia-friendly font with slightly wider letter and word spacing.
- Users who are distracted or made unwell by movement turn animations off. If their device already asks for reduced motion, animations stay off by default.
- Users who cannot tell links from text by colour turn on underlined links. Grayscale helps users who find colour distracting.

## Feature Functions

- Make text smaller or larger across the whole platform with − and + buttons, in steps of 90%, 100% (default), 110%, 120% and 130%.
- Turn on high contrast. Secondary text, borders, form outlines and light grey tones become darker, and the focus outline becomes a thicker black line with a white halo so it stays visible on dark areas such as the video player. Tenant brand colours are not changed.
- Underline text links. Links styled as buttons or menu items keep their look.
- Reduce animations and transitions. Until the user chooses, this follows the device's "reduce motion" setting.
- Switch to a dyslexia-friendly font (Lexend) with wider letter and word spacing.
- Show the platform in grayscale.
- Restore all defaults with "Restore defaults", which is shown once any setting has changed.
- Remember the choice in this browser and apply it on the next visit before the page first appears.

## End-User Value

Users adjust the platform to their own needs in seconds and see the effect immediately, without asking support or knowing their browser settings. The same settings apply on every page, so a user sets them once and then works in comfort.

## How It Works

On desktop, "Accessibility" is an entry in the avatar menu at the bottom of the side navigation, between "Help" and "Activity logs". Selecting it closes the menu and opens the "Accessibility settings" panel beside the avatar. The panel does not cover the whole page, so the user sees each switch's effect on the page behind it. On phones and tablets, "Accessibility" sits with the other account entries at the bottom of the mobile menu, and the panel slides up from the bottom of the screen. It scrolls when a larger text size makes it taller than the screen. There is no "Save" button because every switch applies immediately.

The text size row has labelled − and + buttons around the current percentage; screen readers announce the new size after each step, and the button at either end of the range is marked unavailable without losing keyboard focus. The panel is a labelled dialog. Keyboard focus moves into it and stays there while it is open. Escape, the close button or a click outside closes it. On desktop, focus then returns to the avatar button; on mobile, it returns to the "Accessibility" entry. Each switch has a visible text label, and screen readers announce it as a switch with its on/off state. After "Restore defaults", which also returns the text size to 100%, focus moves to the first switch so it is not lost when the button disappears.

The settings are stored in the user's browser, not on the account. On another device or browser the defaults apply until the user changes them there.

## Key Technical Context

- The panel is `apps/web/app/modules/Accessibility/AccessibilityPanel.tsx`. On desktop it opens from the avatar dropdown in `NavigationFooter.tsx` through `AccessibilitySettingsPopover.tsx`, which is anchored to the avatar trigger. On mobile it opens from `MobileNavigationFooterItems.tsx` through `AccessibilitySettingsSheetItem.tsx`, a bottom sheet. There is no backend or API.
- Each setting is a data attribute on `<html>`: `data-a11y-text-size` (`small`, `large`, `larger` or `largest`), `data-a11y-high-contrast`, `data-a11y-underline-links`, `data-a11y-reduce-motion`, `data-a11y-dyslexia-font` and `data-a11y-grayscale`. The visual rules live in `apps/web/app/index.css`, so no individual component needs to handle the settings.
- The choice is kept in local storage by `accessibilitySettings.store.ts`. A small inline script in `root.tsx` applies it before first paint to avoid a flash of default styles. If storage is blocked, the settings last for the current visit only.
- The text size sets the root font size (90%, 110%, 120% or 130%). The shared typography classes (`h1`–`h6`, `body-*`) use rem units, so they scale with it. Small labels sized in fixed pixels, such as badges, do not grow.
- High contrast applies only to the light theme.
- Reduced motion also reaches JavaScript animations: `AccessibilityMotionConfig.tsx` passes the choice to the `motion` library through `MotionConfig`, and components that check for reduced motion use `useReducedMotionConfig`. Scripted smooth scrolling (`scrollIntoView({ behavior: "smooth" })`) and autoplaying course trailers are not affected by the setting.
- The panel copy is in `accessibilitySettings` in every supported locale.

## Test Evidence

No automated tests cover this feature yet. It was checked by hand in Chrome against a local tenant, signed in as an admin. On desktop (1600px), the panel opens from the avatar menu as a dialog, and focus moves into it. Text size steps from 90% to 130%, and the − and + buttons are marked unavailable at either end. Each switch sets its `<html>` attribute and changes the page visibly. The Lexend font loads. Escape closes the panel and returns focus to the avatar. Settings are already applied when the page reloads, before it finishes loading. "Restore defaults" clears every setting and moves focus to the first switch. At 375px, the panel opens as a bottom sheet from the mobile menu, and closing it returns focus to the "Accessibility" entry. Known limitation: dashboard tiles keep a square size tied to the page width, so at 130% text the event calendar's date rows overlap. The calendar is tight but readable at 120%.
