# Ayllo UI redesign brief

Source: a design review of the running app. Read together with `docs/rebuild-plan.md`, which wins where the two disagree. In particular:

- The move to Next.js on Vercel with Supabase is happening on this branch, by other contributors. UI work lives in `app/(redesign)/`, `components/ayllo/` and `lib/client/`, and talks only to the HTTP endpoints.
- Sign-in is email + password or a magic link (pages under `/login`), not ChatGPT.
- Work on branch `rebuild/vercel-supabase`. Commit locally. Never push.

## Role

Senior product designer and front-end engineer. Redesign the full UI of Ayllo so it looks and feels like a polished, high-end web product. Do not change business logic, API routes, database queries, matching, blocklist, or voice/call server code. All existing tests must stay green.

## How to work

- Fully autonomous: no questions, no waiting for approval. When something is unclear, choose the option that best serves the product promise, note the choice in the final report, and keep going.
- After each phase, run the tests yourself and fix failures before moving on.
- Check your own work visually: run the app, look at each screen at 375 and 1280 px, and fix what looks wrong.

## Product

Ayllo is a free neighbor-to-neighbor giving app for NYC. It is a matching service, not a marketplace:

- A giver posts an item once, with a photo.
- A seeker describes a need once, by voice ("Talk to Ayllo") or by typing. No photo.
- Ayllo keeps checking new posts and puts fitting items in the seeker's Matches inbox, each with the reason it fits and the distance.
- The seeker taps "I'm interested". The giver picks one neighbor. They agree on a private pickup plan. The giver confirms "given" and the item leaves the board.
- There is no chat. Optional phone calls (Vapi) can propose a match and connect both people; they are off by default, with a simulated call as fallback.
- Safety: report, block, a list of banned items, public-place handoff, no addresses stored. "My area" is a neighborhood plus a radius (neighborhood only, 1, 3, 5 or 10 miles).

The core promise is "Ask once. Ayllo comes to you." Every screen should support that promise. Browsing the board is secondary.

## CUNY focus (hackathon direction, applies to every screen)

The hackathon is CUNY-based. Ayllo keeps the same matching system, but speaks first to CUNY students and their neighbors.

- Lead with what students need most: free textbooks (course, title, edition), free food and groceries (sealed and unexpired only), laptops, calculators, winter coats, dorm and apartment basics.
- Landing: eyebrow "For CUNY students and their neighbors". Headline stays "Ask once. Your neighbors do the rest." Subline: "Free textbooks, food and everyday things, shared between CUNY students and neighbors." Quick-ask chips under the voice button: "A textbook for my class", "Groceries this week", "A laptop", "A winter coat".
- The landing demo uses a student example: caption "I need the Calculus textbook for MAT 201", match card "Fits because: textbook · Hunter College · same campus".
- My area: "Your CUNY campus or neighborhood". The 19 CUNY campuses come first in suggestions (the server sends them in `places`; campus names are lowercase keys such as "bmcc", "hunter college": show them in title case, "BMCC" in capitals). Distances and "same campus" come from the server.
- Board: categories "Textbooks & books" and "Food & groceries" first. Food cards and item pages show one plain line: "Sealed, unexpired food only. Check the label for allergens."
- Safety strip: meet in a public campus space (library lobby, student center) or a public place nearby.
- Demo items: textbooks with course and edition, a sealed pantry box, a graphing calculator, a laptop, a winter coat, a desk lamp, spread across CUNY campuses and nearby neighborhoods.
- Never claim an official CUNY partnership or use CUNY logos. Say "for CUNY students", not "by CUNY".

## Information architecture

- Signed out, `/`: short landing page. Hero, a live preview of a match, how it works (3 steps), safety strip, footer.
- Signed in, `/`: the Matches inbox is home.
- Real pages with their own URLs, not pop-ups: `/matches`, `/board`, `/item/[id]`, `/ask`, `/ask/talk`, `/give`, `/me` (My corner: my items, my needs, My area, phone and call settings).
- Dialogs only for short confirmations (report, block, confirm given).
- Desktop nav: logo, Matches, Board, avatar menu, and one primary button "Give an item". "Ask" lives in the hero and in the Matches page, not as a second nav button.
- Mobile: bottom tab bar with Matches, Board, a center "+" (Give or Ask sheet), and Me.

## Screen specs

1. **Landing hero**
   - Headline: "Ask once. Your neighbors do the rest."
   - One large primary control: a voice button "Tell Ayllo what you need", with "or type it" beneath. "Give an item" as the secondary action.
   - Beside it, an animated product demo built in code (not a stock photo): a spoken need appears as a caption, then a match card slides in with "Fits because: study chair · Maplewood · 0.8 mi".
   - One line of trust text: "Always free. Phone optional. Calls only if you opt in."
2. **Talk to Ayllo (`/ask/talk`), the signature screen**
   - Full page, calm, centered.
   - A voice orb with distinct visual states: idle, listening, thinking, speaking, error. The state is also written as a text label.
   - Live captions for both sides (what Ayllo said, what the user said).
   - A "request card" on the side (below on mobile) that fills in live as the conversation goes: item, category, details, pickup preference, first name.
   - Always-visible text input as fallback, a way to interrupt, and an end button.
   - If speech recognition is not supported (Firefox), open straight in typing mode with a one-line explanation.
   - Ends on an editable summary. Nothing is published without the user confirming.
   - If a banned item is requested, show a kind, clear refusal with what is allowed instead.
3. **Matches inbox (`/matches`)**
   - Desktop: list on the left, selected match on the right. Mobile: list, then detail page.
   - Each match shows photo, title, the reason it fits, distance or neighborhood, giver first name, and status.
   - One status line used everywhere in the app: Asked → Matched → Requested → Chosen → Pickup planned → Given.
   - Empty state: show the user's saved needs and "Ayllo is watching new posts for you", plus near matches from the board. Never a blank box.
   - If calls are on, show call status inside the match ("Ayllo is calling you about the grey chair"). Otherwise offer "Try a simulated call".
4. **Board (`/board`)**
   - Tabs: "Items to pick up" and "Neighbors asking". Search, neighborhood and sort stay.
   - Vary the grid: one larger featured card per row group, 4:5 photos, giver credited first ("From Maya · Maplewood").
   - Remove the "Free" badge from every card (everything is free). Keep an "Example" badge only for seed items.
   - No result: "Can't find it? Ask once and Ayllo will watch for it." linking to `/ask`.
5. **Item page (`/item/[id]`)**
   - Large photo gallery, title, condition, neighborhood, giver, handoff type, status line, primary button "I'm interested".
   - Plain note that interest does not reserve the item. Report and Block in a quiet overflow menu.
6. **Give (`/give`)**
   - Photo first, then the fewest fields possible, with suggested attributes shown as editable chips. Preview before publishing.
7. **Me (`/me`)**
   - My items, my needs, My area (neighborhood + radius control), phone and call consent as explicit toggles, blocked users.

## Design system (tokens first, then components)

- Keep the brand: deep green as primary, marigold yellow as the single accent, warm off-white background, near-black green text. Use the accent sparingly: new match, active state, the orb.
- Fonts stay: Bricolage Grotesque for headings, Figtree for text.
- Type scale, only these sizes: 13, 16, 20, 32, 64 px (48 for the hero on mobile). Tight line height and letter spacing on headings.
- Spacing on an 8 px grid. Max content width 1200 px. Generous white space.
- Radius: 12 px for cards and inputs, full for pills and avatars. One soft shadow level plus a 1 px border. No gradients except inside the orb.
- All colors, sizes, radii and shadows as CSS variables in one tokens file. No hardcoded values in components.
- Components: Button (primary, secondary, quiet), Input, Select, Tabs, Chip, Badge, Card, ItemCard, MatchCard, StatusLine, Avatar, Dialog, Sheet, Toast, EmptyState, Skeleton, VoiceOrb, CaptionFeed, RequestCard.

## Motion

- 150–250 ms, ease-out. Card hover lift, match card slide-in, orb state changes, skeletons while loading, a small success moment when an item is marked given.
- Respect `prefers-reduced-motion`.

## Copy

- Plain, warm, short. Sentence case. Verbs on buttons ("Give an item", "I'm interested", "Plan pickup").
- Never show internal or test data (ids, "QA match", test labels) in the UI. Hide test items from the UI and show demo items with realistic names, varied photos and real NYC neighborhoods. Do not delete data that tests depend on.
- Remove the contradiction between "No phone number needed" and phone verification. Use "Phone optional. Calls only if you opt in."

## Quality bar

- Mobile first. Check 375, 768 and 1280 px.
- WCAG AA contrast, visible focus rings, full keyboard use, labels on every control, live region for captions, 44 px touch targets.
- Every screen has loading, empty, error and success states.
- No layout shift on load. Images sized and lazy-loaded.

## Constraints

- Keep every existing feature working: give, ask by voice and by form, matching, My area, reservation, pickup plan, confirm given, reports, blocks, banned items, the 10 AI calls per day limit, simulated call.
- Components stay free of hosting-specific code.
- Prefer no new dependencies.
- No secrets in code. Node 22. Do not place real phone calls or send SMS.

## Done when

- A first-time visitor understands "ask once, matches come to you" within 5 seconds of the landing page.
- A need can be posted by voice in under a minute without touching a form.
- No item or match opens in a pop-up, and every one has a shareable URL.
- No test data is visible anywhere.
- All tests pass.
- Screenshots of every screen at 375 and 1280 px are saved in `docs/redesign-screens/`.
