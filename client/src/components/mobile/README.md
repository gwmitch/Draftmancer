# Phone layout

A layout for drafting on a phone. It covers a standard draft (picking, waiting, the review phase) and the resulting deck. Everything else (the lobby, settings, other game modes) stays on the desktop layout, which still works on a phone.

## When it is used

The `layout` setting (`App.ts`, stored with the other settings) is one of:

- `ask` (default): when a draft starts on a phone, ask once whether to use the phone layout, and remember the answer.
- `mobile`: use it while drafting and for the deck.
- `desktop`: never use it.

"A phone" is a screen at most 700px wide whose main pointer is a finger (`phoneLayout.ts`), so a narrow desktop window never triggers the question. On a phone using the desktop layout, a "Phone layout" button is shown while drafting. Both layouts offer a way back to the other.

To try it on a computer, add `?layout=mobile` to the URL and start a draft (the browser's device toolbar gives the phone size).

## How it plugs in

App.vue renders `<MobileApp>` instead of the desktop layout when App's `mobileLayout` is true. The layout keeps no game state of its own: App provides itself (`provide()` in App.ts), and the components read its state and call its methods through `useApp()` from `appContext.ts`. Picking, burning and the Arena export are App's own methods, so the rules cannot drift from the desktop layout's.

The changes outside this folder are in App.ts (the setting, `mobileLayout`, `provide`, asking on draft start) and App.vue (the switch and the "Phone layout" button). The layout is loaded on demand, so desktop users don't download it.

## Files

| File              | What it is                                                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `phoneLayout.ts`  | The setting's values, the phone check and the question. Loaded with App, so kept tiny.                                                             |
| `appContext.ts`   | `useApp()` and small card helpers (image, colour group, sorting).                                                                                  |
| `MobileApp.vue`   | Root: picks the screen from App's game state, the connection bar; shared colours, buttons and headings.                                            |
| `MobileDraft.vue` | Draft screen: pack and pick number, the timer, the Pack/Picks switch, the Pick button.                                                             |
| `MobilePack.vue`  | The current pack: a carousel that follows the finger and coasts, three zoom levels (the last shows the whole pack as a grid), reordering, burning. |
| `MobilePicks.vue` | Your picks as a list, a grid or stacks by mana value, with colour counts and the mana curve.                                                       |
| `MobileDeck.vue`  | After the draft: your cards and the Arena export.                                                                                                  |

## Choices worth knowing

- **Speed:** cards move by `transform` and `opacity` only. Both the pack and the picks stay mounted, so switching between them is a visibility change. The carousel's position is a fractional card index animated with `requestAnimationFrame`.
- **Style:** colours, the bevelled buttons, small-caps titles and the green selection glow follow `css/app.css`. Global rules from the desktop stylesheets that would leak in are reset in `MobileApp.vue`.
- **Preferences:** the zoom level and the picks display are remembered in `localStorage` (`draftmancer-mobile-*` keys). They are view state, so they are not part of the synced settings.
- **Connection:** instead of the desktop's full-screen "Disconnected!" and "Reconnected!" pop-ups (App.ts skips them in this layout), a thin bar says it is reconnecting. A phone freezes the page in the background and often comes back with a dead connection that the socket would take up to the ping timeout to notice, so after more than 5 s away the layout reconnects at once (`MobileApp.vue`).
- **No new dependencies.**

## Tests

`test/frontend/mobileDraft.ts` drafts against bots at phone size with the phone layout.
