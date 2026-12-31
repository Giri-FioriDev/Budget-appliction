# UI/UX audit and enhancement proposal

2027 City Planner + 50/30/20 Budget Tracker. The findings below describe the app before any changes. See "Implementation status" at the end for what has since been done.

## Summary

- The visual idea is strong and specific: a city where each window is a day, glass cards, a sky that changes by tab, and a tactile water glass and medicine capsule. Keep it.
- The weak points are underneath: text contrast over the bright sky, two separate design systems on one page (planner and budget), a Money tab that holds two money apps, and keyboard and screen reader gaps.
- **Recommendation: refine, do not redesign.**

| Dimension | Score (0-4) | Main reason |
|---|---|---|
| Accessibility | 1 | Contrast near 2:1 on headings, mouse-only heatmap, modals without dialog semantics |
| Performance | 2 | 3D loop idles correctly; heavy blur, many CSS layers, unpinned Chart.js |
| Theming and consistency | 1 | Two token sets, `!important` overrides (685 counted in an earlier scan) |
| Responsive | 2 | Works on phones, with clipping, one layout bug and long scrolls |
| Product coherence | 2 | City concept is distinctive; budget section reads as a different product |
| **Total** | **8/20** | |

### How this was checked, and its limits

- Screenshots at 1440x900, 820x1180 and 390x844 of a temporary copy with sign-in and the Firebase script removed, using empty state and the built-in sample data.
- Design detector (`impeccable detect`), code reading and pixel contrast sampling.
- **Not tested:** signed-in data, budget charts and heatmap with data, the import preview with a real file, edit modals, a physical phone, real touch gestures, a screen reader, frame rate.

---

## 1. Installed skills

| Installed skill | Purpose | Applicable area | Potential improvement |
|---|---|---|---|
| impeccable (project) | Design audit, critique, polish, adapt, animate, harden, document | All UI work | Main tool: contrast, layout, responsive fixes, a written design system |
| frontend-design (plugin) | Visual direction and typography | Visual design | Sharpen type and hierarchy without generic styling |
| awesome-design-md | Reference design systems from known brands | Design system | Borrow token structure, for example Apple or Linear |
| dataviz (built-in) | Chart and dashboard method, palette checks | Money tab | Consistent, colour-blind-safe donuts, trends and heatmap |
| ponytail | Smallest change that solves the task | Component architecture | Delete duplicate CSS instead of adding override layers |
| superpowers:brainstorming, writing-plans | Agree scope, then plan | Before implementation | Decide the Money tab structure before coding |
| superpowers:verification-before-completion | Evidence before claiming done | QA | Screenshot proof for every fix |
| claude-mem:design-is | Audit against Dieter Rams' principles | Critique | Optional second opinion |
| claude-mem:smart-explore | Structural code search | 11,000-line file | Cheaper navigation |
| run | Launch and drive the app | Testing | Check changes in the real app |
| code-review, simplify | Review diffs | Quality | Catch regressions and duplication |
| graphify | Codebase knowledge graph | Architecture | Map CSS and JS dependencies before refactoring |

The other installed skills (documents, scheduling, git, memory tools) do not apply. No dedicated accessibility or performance skill is installed; `impeccable audit` and `impeccable optimize` cover both.

---

## 2. Current application

### Strengths

- The city gives date navigation a purpose and makes progress visible.
- The planner half has a coherent token set, spring-like easing, press feedback and 44px main buttons.
- Water and medicine trackers give immediate, satisfying feedback.
- Empty states on Goals, Medicine, Money and Year say what to do next.
- "See it with sample data" is an excellent first-run aid.
- Reduced motion is respected in the planner CSS, and the 3D loop stops when nothing moves.
- Destructive actions ask for confirmation or offer Undo.

### Weaknesses, by priority

**P1: fix first**

| # | Issue | Evidence | Impact |
|---|---|---|---|
| 1 | Low text contrast over the sky and on glass | Measured: Today subtitle 2.2:1, grey date 1.9:1, calendar weekdays 2.4:1, sign-in text 2.2:1, card secondary text 3.2:1. Text shadows help slightly and are not counted. WCAG AA needs 4.5:1, or 3:1 for large text | Hard to read, especially outdoors |
| 2 | Money tab holds two money interfaces | Savings goal and money in/out cards sit above a full "Budget Overview" with its own header, tabs and settings | Unclear where to add an expense; two meanings of "savings" |
| 3 | Heatmap days are mouse only | Plain `div` cells with click and mouse listeners, no tab stop or label | Keyboard and screen reader users cannot open a day |
| 4 | Most modals lack dialog behaviour | Only the calculator has `role="dialog"`. Escape handlers cover calculator, edit, import and trip edit, not copy or Firebase config | Focus can leave the modal; screen readers are not told one opened |

**P2: next**

| # | Issue | Evidence |
|---|---|---|
| 5 | Empty glass bar on Goals at 900px and below | `#steps{display:block!important}` (index.html:5012) overrides `[hidden]` |
| 6 | Medicine, which is time-sensitive, is below the fold | Not visible at 1440x900; about two screens down on a phone |
| 7 | Today on a phone: date wraps badly and day arrows float over the buildings | 390px screenshot |
| 8 | Calendar on a phone: the selected month is off screen | Month strip starts at January while December is selected |
| 9 | Savings fields clip on a phone | "Amount you nee" at 390px |
| 10 | Budget summary text touches its box borders | "Net Monthly Income", "Month Spent" and similar; detector agrees |
| 11 | Import preview table is likely to scroll sideways on phones (inferred from code, not seen) | Fixed column widths total 595px before the description column |
| 12 | Money copy says "every dollar" while the currency is euro | Empty-state text on Money |
| 13 | Very small text | 10px "All Months" badge; other sizes under 11-12px |
| 14 | Two feedback systems | `#toast` with Undo for the planner, `#toastHost` plus native `confirm` and `prompt` for the budget. Toast type is guessed from words in the message |
| 15 | No profile area | Sign out and email sit in the page footer |

**P3: polish**

- Sign-in shows developer options ("Configure Firebase Connection") to every user, and uses emoji as icons. Emoji also appear in budget headings.
- Calendar title overlaps buildings; day arrows are faint there.
- Controls below the 44px comfort size (all above the 24px AA minimum): checkbox 26px, time remove 28px, schedule actions 34px, medicine header buttons 36px, delete 40px.
- Chart.js loads from an unpinned CDN address, so a new release could break charts without a code change.

### Usability review (Nielsen heuristics, 0-4)

| Heuristic | Score | Note |
|---|---|---|
| Visibility of status | 2 | Sync status sits in the footer; no offline notice found |
| Matches the real world | 3 | Plain language; "windows lit" needs a first-time hint |
| User control | 3 | Undo and cancel in most places |
| Consistency | 1 | Two visual and interaction systems |
| Error prevention | 2 | Income lock and confirms; free-text amounts |
| Recognition over recall | 3 | Labels mostly visible; mood icons have no visible labels |
| Efficiency | 2 | Few keyboard shortcuts |
| Minimalism | 2 | Money overview repeats balances and totals |
| Error recovery | 2 | Messages name the failure, rarely the fix |
| Help | 2 | Good empty states, little else |
| **Total** | **22/40** | |

Detector false positives: the "dark glow" findings are dark text shadows that aid legibility.

---

## 3. Proposed improvements

Effort: S is a contained CSS or markup change, M touches several areas, L restructures.

Your brief broke off at "Improved" under 3A, so the headings after A are my inference.

### A. Visual design

| Proposal | Detail | Effort | Skill |
|---|---|---|---|
| Readability layer | A soft darkening behind headings that adapts to sky brightness; raise secondary text from 72% to about 90% opacity; denser card tint. Re-measure every tab | S | impeccable colorize, audit |
| One token set | Move budget colours, radii, spacing and type onto the planner's variables | M | impeccable extract, document |
| Type scale | Five or six sizes, 12px floor, tabular figures for money | S | impeccable typeset |
| Palette roles | Gold for progress and "done", green for income, one red for overspend and missed, blue for water only | S | dataviz |
| Icons | Replace emoji with the existing line-icon set | S | impeccable polish |
| Flatter cards | Remove boxes inside boxes on the budget overview; use spacing and dividers | M | impeccable layout |

### B. Navigation and structure

| Proposal | Detail | Effort |
|---|---|---|
| One Money tab | A single header and "Add" action, then Overview, Buckets, Trips, Data. Savings goal becomes a card inside Savings | L |
| Today order | Show a compact "next dose" line near the top; on phones order by what is still undone | M |
| Phone tab bar | Move the five tabs to the bottom, within thumb reach | M |
| Date control | Join the arrows to the date title and add "Today"; let users tap the date to open Calendar | S |
| Buildings | Keep them as the signature navigation, add a one-time hint, and provide a keyboard path (arrow keys move by day) | M |
| Account menu | Avatar in the header with email, sync status, currency, export and sign out | M |

### C. Interaction and feedback

- One toast component with Undo; replace native `confirm` and `prompt` with in-app dialogs. (M)
- Loading placeholders for budget figures and charts, so zero is not shown before data arrives. (S)
- Visible "saved", "offline" and "sync failed" states near the header. (M)
- Import: state that only CSV is accepted, show per-row problems and a clear summary after import. (M)
- Small motion only where it confirms something: a window lighting, a dose filling the capsule. Extend reduced motion to charts and the budget section. (S, impeccable animate)

### D. Responsive

- Fix items 5, 7, 8, 9 and 10 above. (S)
- Import preview becomes stacked rows under 640px. (M)
- Full-height sheets for modals on phones. (M)
- Minimum 44px touch areas, enlarging the hit area without enlarging the icon. (S, impeccable adapt)

### E. Accessibility

- Native `<dialog>` for all modals: focus trap, Escape and focus return come built in. (M)
- Heatmap cells become buttons with a label such as "12 March, spent 40 euro", with arrow key movement. (M)
- `scope="col"` on table headers, a text alternative for each chart, one `h1` per view. (S)
- Status shown with text or icon as well as colour. (S)

### F. Architecture and performance

- Consolidate the style blocks and remove `!important` layers as each area is touched, not in one rewrite. (L)
- Pin the Chart.js version. (S)
- Measure blur cost on a mid-range phone before reducing it; reduce radius or nesting only if frames drop. (S)
- Splitting `index.html` into CSS and JS files would help maintenance and needs no build step. (L, optional)

---

## 4. Suggested order

| Phase | Contents | Why this order |
|---|---|---|
| 1. Quick fixes | Items 5, 8, 9, 10, 12, 13; contrast layer; pin Chart.js | Visible gains, low risk |
| 2. Accessibility | Dialogs, heatmap keyboard, table and chart labels, touch areas | Removes real barriers |
| 3. Design system | Shared tokens, one toast, icons, flatter cards | Makes later work cheaper |
| 4. Structure | Unified Money tab, Today order, bottom tabs, account menu | Largest change; agree on mockups first |

**Protect during all phases:** Firestore data shape, sign-in flow, import and export, calculator, building navigation.

## Decisions needed

1. Should the two money interfaces be merged, or kept and clearly separated as "Goal" and "Budget"?
2. Are bottom tabs on phones acceptable?
3. Is this for your own use or for other users? That decides how much the sign-in and first-run screens matter.

## Implementation status

Done in `index.html` (not committed):

- Today: joined date controls, Medicine card with streak, readable headings, bottom tabs on phones.
- Money: Goal / Budget switch. Sign-in: plain-language intro, redirect and setup under "Trouble signing in?".
- Fixes: items 1, 2 (as two labelled views), 3, 4, 5, 6, 8, 9, 10, 12, 13 (the "All Months" badge only), table header scope, chart labels, larger touch areas, pinned Chart.js.

Still open: import preview on phones (11), one toast and in-app confirm dialogs (14), account menu (15), shared design tokens, icons in place of emoji, flatter cards, loading and offline states, other small text sizes.

Contrast was not re-measured after the changes. Testing used an in-memory stand-in for Firebase, not a real account or device.
