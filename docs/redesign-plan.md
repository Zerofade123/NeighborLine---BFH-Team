# Ayllo redesign plan

Phase 1 delivered the foundation: tokens, components, the app shell, the browser data layer and the Talk to Ayllo engine. This document is what the page engineers build on. It has five parts:

1. How to build a page on the foundation
2. Audit of the old app: every screen, state and action, with its endpoint
3. Old to new map
4. Six work packages (P1 to P6) with disjoint folders
5. The unified status line

Read with `docs/redesign-brief.md` (what to build) and `docs/rebuild-plan.md` (the HTTP contract, which wins where they disagree).

**Who Ayllo speaks to first.** The hackathon is CUNY-based. Ayllo stays the same matching system but speaks first to CUNY students and their neighbors: free textbooks (with the course and the edition), free food (sealed and unexpired), laptops, calculators, winter coats, dorm and apartment basics, with handoff at public campus spots. The demo data already reflects it (`lib/client/examples.ts`, `lib/client/fixtures.ts`, illustrations in `public/demo/`): areas mix CUNY campuses (BMCC, Hunter College, Brooklyn College, Queens College, City College) with NYC neighborhoods, the categories start with "Textbooks & books" and "Food & groceries", and `foodRuleCopy` holds the food rule. Page copy should follow: examples in placeholders and empty states are a textbook, a calculator, a winter coat, a pantry box; pickup spots are public campus places (library entrance, main gate, building lobby).

---

## 1. How to build a page on the foundation

### Rules

- Pages live in `app/(redesign)/<route>/`. The root layout `app/(redesign)/layout.tsx` already loads the fonts, `tokens.css`, `base.css`, the `ToastProvider` and the `AppShell`. A page renders only its own content: no `<html>`, no navigation, no outer container (the shell already centers the page at 1200 px with gutters).
- Styling: CSS Modules next to the page (`page.module.css`) using only the variables of `components/ayllo/tokens.css`. No hex color, no pixel size, radius, shadow or duration typed in a page. Only sizes 13, 16, 20, 32 and the display size exist (`--text-13`, `--text-16`, `--text-20`, `--text-32`, `--text-display`). Spacing comes from `--space-*` (8 px grid). No gradients (the orb is the only exception and it is already built).
- No Tailwind, no `components/ui/`, no new dependency, no change to `package.json`.
- Data: import from `lib/client/*` only. Never import server code, never call `fetch` directly. If an endpoint is missing, report it instead of working around it.
- Do not edit `components/ayllo/**` or `lib/client/**`. Six packages build on them at the same time. If a component lacks something, compose around it in your own folder (`app/(redesign)/<route>/_components/`) and list the gap in your report.
- Import each component from its own file (no barrel): `import { Button } from "@/components/ayllo/Button"`.
- Routes: use `routes` from `@/components/ayllo/AppShell` (`routes.matches`, `routes.match(id)`, `routes.item(id)`, `routes.talk`...) instead of typing paths.
- Every page has four states: loading (Skeleton), empty (EmptyState, never a blank box), error (EmptyState `tone="error"` with "Try again" calling `refresh()`), success. Mutations show a loading Button and end with a toast (`useToast().success(...)`) or an inline error.
- Pages that need an account wrap their content in `<SignInGate>`. A 401 from any call arrives as `ApiError` with `signIn === true`: send the person to `loginHref(currentPath)`.
- One `h1` per page, through `<PageHeader>`. Sentence case. Verbs on buttons.
- Never show an id, a score as a percentage, or test data. List functions already hide test rows (`lib/client/visible.ts`).
- Check 375, 768 and 1280 px, keyboard only, and with reduced motion.

### Running without a backend: fixture mode

The old backend cannot run under `next dev` in a worktree. In development the API client can answer from fixtures instead (`lib/client/fixture-mode.ts`). Add the query once, it is kept for the tab:

| URL | What you get |
| --- | --- |
| `?fixtures=maya` | Signed in as Maya (Harlem, 3 mi) with matches, items, needs, requests, calls |
| `?fixtures=guest` | Signed out |
| `?fixtures=empty` | Signed in, nothing posted: empty states |
| `?fixtures=error` | Every request fails: error states |
| `?fixtures=slow` | As maya, 1.5 s per answer: loading states |
| `?fixtures=off` | Back to the real API |

Fixtures simulate the happy paths and simple mutations, not the server's validation. Fixture mode is never part of a production bundle.

### See everything first

Open `/dev/components?fixtures=maya` (the gallery, `app/(redesign)/dev/components/`): every component in every state, with the fixtures. Screenshots at 375 and 1280 px are in `docs/redesign-screens/phase1/`. Run the tests with `node --experimental-strip-types --test tests/talk.test.ts`.

### Components (`components/ayllo/`)

| Component | File | Use |
| --- | --- | --- |
| `Button`, `IconButton` | `Button.tsx` | `variant` primary, secondary, quiet. `tone="danger"`. `size` sm, md, lg. `loading`. `href` renders a link. One primary per view |
| `Field`, `useFieldControl` | `Field.tsx` | Label, hint, error and optional mark around one control. Wires ids and `aria-describedby` |
| `Input`, `Textarea`, `Select` | `Input.tsx` | Controls. Always inside a `Field` |
| `Checkbox`, `Toggle`, `RadioPills` | `Choice.tsx` | Consent checkboxes, on/off settings (role switch), radius and condition pickers |
| `Tabs`, `TabPanel` | `Tabs.tsx` | In-page tabs (Board). Arrow keys move, roving tabindex |
| `SubNav`, `MeNav`, `meRoutes` | `SubNav.tsx` | Link tabs between the pages under `/me`. Shared by P5 and P6 |
| `Chip` | `Chip.tsx` | Static, removable (`onRemove`) or editable (`onEdit`) value chips |
| `Badge`, `CountBadge` | `Badge.tsx` | Short labels. Tone `example` is the only badge allowed on a photo. There is no Free badge |
| `Avatar` | `Avatar.tsx` | A first-name initial. No profile photos |
| `Card`, `Notice` | `Card.tsx` | Surface with border and the one shadow. `Notice` for inline info, success, warning, danger |
| `Photo` | `Photo.tsx` | Sized image with a fixed ratio and a fallback tile. No layout shift |
| `PhotoGallery` | `PhotoGallery.tsx` | Item page gallery: main 4:5 photo, thumbnails, arrow keys |
| `ItemCard`, `ItemCardSkeleton` | `ItemCard.tsx`, `Skeleton.tsx` | Board card. "From Maya · Harlem" first, `featured` variant, request variant without photo |
| `MatchCard`, `MatchCardSkeleton` | `MatchCard.tsx`, `Skeleton.tsx` | Inbox row: photo, title, "Fits because", distance, giver, status |
| `StatusLine`, `statusProps` | `StatusLine.tsx` | The six steps. `variant="compact"` in cards, `full` on detail pages |
| `Dialog` | `Dialog.tsx` | Short confirmations only: report, block, confirm given, remove number |
| `Sheet` | `Sheet.tsx` | Bottom sheet for a short choice on mobile |
| `Menu` | `Menu.tsx` | Avatar menu and the quiet overflow menu (Report, Block) |
| `ToastProvider`, `useToast` | `Toast.tsx` | `toast.success("Item posted")`, `toast.error(...)`. Provider is already in the layout |
| `EmptyState` | `EmptyState.tsx` | Empty and error states, with actions and extra content |
| `Skeleton`, `SkeletonGroup` | `Skeleton.tsx` | Loading placeholders. Wrap a set in `SkeletonGroup label="Loading matches"` |
| `VoiceOrb` | `VoiceOrb.tsx` | idle, listening, thinking, speaking, error. The state is also written as text |
| `CaptionFeed` | `CaptionFeed.tsx` | Live captions of both speakers (`role="log"`, polite) |
| `RequestCard` | `RequestCard.tsx` | The request filling in live: item, category, details, pickup, near, first name |
| `Container`, `PageHeader`, `Section` | `Page.tsx` | Page width (`narrow` 720 px for forms and detail), the h1 block, titled sections |
| `SignInGate` | `SignInGate.tsx` | Skeleton while the session loads, "Sign in" when signed out, children when signed in |
| `Logo` | `Logo.tsx` | Wordmark |
| `Icon` | `Icon.tsx` | The icon set (`iconNames`). Decorative unless `label` is set |
| `AppShell`, `AppShellView`, `routes` | `AppShell.tsx` | The frame. Pages do not render it |

### Client layer (`lib/client/`)

| File | Functions |
| --- | --- |
| `api.ts` | `ApiError` (`status`, `signIn`), `toApiError`, `api`, `get`, `post`, `patch` |
| `hooks.ts` | `useSession()`, `useMatches()`, `useListings()`, `useMine()`, `useBlocks()`, `usePhoneProfile()`, `useCallJobs(live?)`, `refreshAfterChange()`, `refreshSession()`, `resetClientData()`, `signOutAndReset()` |
| `session.ts` | `getSession`, `signIn`, `signUp`, `sendMagicLink`, `signOut`, `saveArea(area, radius)`, `loginHref(next)` |
| `listings.ts` | `listListings`, `getListing(id)`, `createListing`, `chooseNeighbor(listingId, requestId)`, `releaseListing`, `confirmGiven`, `savePickupPlan(listingId, notes)`, `setListingCalls(listingId, enabled)`, `sendInterest(listingId, payload)`, `withdrawRequest(requestId)`, `getMine()` |
| `matches.ts` | `listMatches`, `markMatchRead`, `dismissMatch`, `refreshMatches` (prefer the `useMatches()` actions) |
| `needs.ts` | `saveNeedDetails`, `markNeedFulfilled`, `cancelNeed`, `reopenNeed`, `setNeedCalls` |
| `enrichment.ts` | `requestConversationTurn`, `isRefusal`, `requestDraft(notes)`, `suggestAttributes({title, description, photo})` |
| `safety.ts` | `reportTarget`, `blockUser`, `unblockUser`, `listBlocks` |
| `voice.ts` | `getPhoneProfile`, `savePhonePreferences`, `startVerification`, `checkVerification`, `removePhoneNumber`, `listCallJobs`, `retryCall`, `canUseCalls` |
| `status.ts` | `statusForMatch`, `statusForRequest`, `statusForIncomingRequest`, `statusForNeed`, `statusForListing`, `statusForPublicListing`, `statusForCall`, `callSentence`, `callInProgress`, `canRetryCall` |
| `format.ts` | `firstName`, `plural`, `relativeTime`, `timeLeft`, `shortDate`, `formatMiles`, `areaLine`, `giverLine`, `needItem`, `summarizeMatch` |
| `categories.ts` | `categories` (9, starting with "Textbooks & books" and "Food & groceries"), `categoryLabel`, `categoryIcon`, `guessCategory`, `conditions`, `radiusChoices`, `radiusLabel`, `radiusShortLabel`, `attributeKeys`, `attributeLabels`, `objectTypes`, `cleanAttribute`, `reportReasons`, `allowedInsteadCopy`, `foodRuleCopy`, `limits` |
| `examples.ts` | `exampleItems`, `exampleRequests`, `exampleListings`, `campusAreas`, `findExample`, `isExampleId`, `exampleDemo` (the landing demo script) |
| `visible.ts` | `isTestData`, `hideTestData` (already applied by the list functions) |
| `talk/useTalk.ts` | `useTalk()` : state (`phase`, `captions`, `fields`, `draft`, `refused`, `voiceSupported`, `micBlocked`, `finished`...) and actions (`start`, `sendText`, `interrupt`, `end`) |
| `talk/draft.ts` | `buildDraft(answers, base)`, `answersFrom`, `toListingPayload(draft)`, `DEFAULT_PICKUP` |

After a mutation call `refreshAfterChange()` (board, My corner, inbox, blocks) or the `refresh()` of the hook you used. After sign-in call `resetClientData()`. After saving My area call `refreshSession()` and `refreshAfterChange()`.

---

## 2. Audit of the old app

The old UI is one page (`frontend/index.html`, `frontend/app.js`, `community.js`, `voice.js`, `request-flow.js`, `request-assist.js`) with one `<dialog>` that hosts every screen. All paths below are under `/api/`.

### 2.1 Page chrome

| Element | Content | Notes |
| --- | --- | --- |
| Header | Browse, How it works, Matches pill with count, My corner pill, Sign in, Ask, Give an item | Two primary buttons compete |
| Hero | Two doors: ask and give | |
| Board | Tabs "Items to pick up" and "Neighbors asking", search, neighborhood select, sort (newest, A to Z), cards with heart, tags Free, Example, Reserved | Polls `GET listings` every 15 s and on focus |
| How it works | Steps | |
| Footer | Listen to the idea (audio), About this prototype, Phone introductions, Try a simulated call | |
| Mobile tab bar | Browse, Matches, +, My corner, How | |
| Toast | One line, auto dismiss | |

### 2.2 Screens inside the dialog

| # | Screen | States | Actions and endpoints |
| --- | --- | --- | --- |
| 1 | Post chooser | | Give or ask |
| 2 | Item detail | available, reserved, own item, example item | Gallery. "I'm interested" opens 3. "Manage my listing" opens 9. Report opens 14, Block opens 15 |
| 3 | Interest request | form, sending, success "Your introduction is on its way.", errors (own item, already asked, item gone, 401) | `POST listings/:id/requests` `{needId or "new", needTitle, name, message, callOptIn}` |
| 4 | Give composer | photos (up to 4, camera or file, compressed JPEG), fields, AI suggestion, draft restore | `POST enrichment` `{title, description, photo, consent: true}` returns suggested attributes. Draft kept in IndexedDB |
| 5 | Ask composer (typed) | form, AI rewrite | `POST enrichment` `{action: "request-draft", notes, consent: true}` |
| 6 | Talk to Ayllo | path chooser, area form, conversation (orb, chips, log, text input), refusal, AI limit reached | `POST enrichment` `{action: "request-conversation", answer, question, fields, turn, history, consent: true}` returns `{available, turn: {question, ready, fields}, message}`. 10 AI calls per day, then 429 |
| 7 | Review and publish | preview, confirm checkbox (requests), publishing, banned item 400, validation 400 | `POST listings` `{kind, title, description, category, condition, name, area, pickup, photos, attributes, callOptIn}` |
| 8 | My corner | tabs My items, My needs, Requests sent, Saved, Settings. Loading, empty per tab | `GET mine` returns `{listings, requests, incoming, needs, pledges}` |
| 9 | Manage my item | incoming requests list, reserved, given | Choose: `PATCH listings/:id` `{status: "reserved", requestId}`. Release: `{status: "available"}`. Given: `{status: "given"}` with confirmation. Pickup plan: `{action: "handoff", notes}`. Calls: `{action: "phone-introductions", enabled}` |
| 10 | Requests sent | pending, accepted (with pickup plan), completed, covered, expired, withdrawn, unavailable | Withdraw: `PATCH requests/:id` `{action: "withdraw"}` |
| 11 | My needs | open, fulfilled, cancelled | Details: `PATCH needs/:id` `{action: "details", area, description, attributes}`. Calls: `{action: "phone-introductions", enabled, area, description}`. Got it elsewhere: `{action: "fulfilled"}`. Stop: `{action: "cancelled"}`. Reopen: `{action: "reopen"}` |
| 12 | Settings | My area, My matches, Phone introductions, Call history, Blocked users, Simulated call, About, Sign out | My area: `POST profile` `{area, radius}` with radius in 0, 1, 3, 5, 10 |
| 13 | Matches inbox | loading, empty, list with New marks, refreshing | `GET matches` returns `{matches, unread, delivery, aiSuggestionsAvailable}`. Check again: `POST matches` `{action: "refresh"}`. Read: `PATCH matches/:id` `{action: "read"}`. Not for me: `{action: "dismiss"}` |
| 14 | Report | reasons unsafe_item, misleading, harassment, spam, other. Details. Sent | `POST safety` `{action: "report", targetType, targetId, reason, details}` |
| 15 | Block | confirm, done | `POST safety` `{action: "block", targetType, targetId}` |
| 16 | Blocked users | list, empty | `GET safety` returns `{blocks: [{id, label, created_at}]}`. Unblock: `PATCH safety/:id` `{}` |
| 17 | Phone settings | service off, no number, code sent, verified, paused | `GET voice/profile`. `PATCH voice/profile` `{firstName, recipientConsent, giverConsent, paused}`. `POST voice/verification` `{firstName, phone, verificationConsent: true}`. `POST voice/verification-check` `{code}`. `POST voice/remove-number` `{}` |
| 18 | Call history | list, empty, retry | `GET voice/jobs`. `POST voice/retry` `{jobId}` |
| 19 | Simulated call | intro, yes, no | Scripted in the browser, no endpoint, no real call |
| 20 | Sign in | ChatGPT sign-in | Replaced: `POST auth/sign-in`, `POST auth/sign-up`, `POST auth/magic-link`, `POST auth/sign-out`, `GET session` |
| 21 | Pledges | legacy demo | `POST pledges`. Dropped |

### 2.3 Server rules the UI must respect

- Signed out: `GET listings` and `GET session` work. Everything else answers 401 `{error, signIn: true}`.
- Listing limits: title 90, description 1500, name 50, area 60, pickup 240 and required (`limits` in `categories.ts`). Category is one of the ids in `categories` (the old server knows 8; `food` is being added by the backend migration). Condition is Like new, Good, Well-loved or Not applicable (requests).
- Photos: 1 to 4 JPEG data URLs for an offer, none for a request. Compress in the browser to 1400 px on the long side, under about 1.3 MB of data URL.
- Banned items answer 400 with a message. Show it kindly with `allowedInsteadCopy`.
- Interest does not reserve an item. Only the giver choosing a neighbor does.
- AI help is optional: `session.aiAvailable` false means set questions and no suggestion button. The limit is 10 AI calls per day (429).
- No real phone call or SMS in development. The simulated call is always available.

### 2.4 Problems found, fixed by the redesign

- Everything opens in a pop-up: no shareable URL, back button closes the app. Fixed by real pages.
- Two primary buttons in the header, a Free tag on every card, test rows visible on the board.
- "No phone number needed" next to phone verification. New line: "Phone optional. Calls only if you opt in."
- Status words differ per screen (reserved, accepted, on its way...). Fixed by the unified status line.
- Empty lists are blank boxes.

---

## 3. Old to new map

| Old | New page | Package | Main components |
| --- | --- | --- | --- |
| Hero, How it works, footer | `/` (signed out) | P1 | `VoiceOrb`, `CaptionFeed`, `MatchCard`, `Button` |
| ChatGPT sign-in | `/login` | P1 | `Tabs`, `Field`, `Input`, `Button`, `Notice` |
| Sign out (settings row) | Avatar menu (shell) and `/me/settings` | shell, P6 | `Menu`, `Button` |
| Post chooser | Give or Ask sheet (shell, mobile), hero and Matches page | shell | `Sheet` |
| Ask composer (typed), review | `/ask` | P2 | `Field`, `Input`, `Textarea`, `RequestCard`, `Notice` |
| Talk to Ayllo | `/ask/talk` | P2 | `VoiceOrb`, `CaptionFeed`, `RequestCard`, `Input` |
| Matches inbox | `/matches`, `/matches/[id]` | P3 | `MatchCard`, `StatusLine`, `EmptyState` |
| Item detail | `/item/[id]` | P3 | `PhotoGallery`, `StatusLine`, `Menu`, `Button` |
| Interest request | Section on `/item/[id]` and `/matches/[id]` | P3 | `Field`, `Select`, `Textarea`, `Checkbox` |
| Report, Block | `Dialog` from the overflow menu | P3 | `Dialog`, `RadioPills`, `Textarea` |
| Simulated call | Section on `/matches/[id]` | P3 | `VoiceOrb` (size sm), `CaptionFeed`, `Button` |
| Board | `/board` | P4 | `Tabs`, `ItemCard`, `Input`, `Select`, `EmptyState` |
| Give composer, review | `/give` | P4 | `Photo`, `Chip`, `Field`, `ItemCard` (preview) |
| My corner: My items, manage item | `/me`, `/me/items/[id]` | P5 | `MeNav`, `Card`, `StatusLine`, `Dialog` |
| My corner: My needs, Requests sent | `/me/needs` | P5 | `MeNav`, `Card`, `StatusLine`, `Chip` |
| Settings: My area, phone, call history, blocked | `/me/settings` | P6 | `MeNav`, `RadioPills`, `Toggle`, `Dialog` |
| Saved (heart, localStorage) | Dropped. The inbox replaces saving: ask once and matches come | | |
| Pledges | Dropped (legacy demo) | | |
| Listen to the idea, About this prototype | Dropped from the product UI | | |

---

## 4. Work packages

Each package owns its folders and nothing else. Shared code is read-only. Every package ships its own `page.tsx`, `page.module.css`, `_components/`, and screenshots at 375 and 1280 px in `docs/redesign-screens/<package>/`.

Common to all: states loading, empty, error, success. Copy in sentence case. `SignInGate` on private pages. Fixture mode to review.

### P1. Landing and login

**Owns:** `app/(redesign)/page.tsx` and `app/(redesign)/_landing/**`, `app/(redesign)/login/**`.

Note: `app/route.ts` currently serves the old UI at `/` and a page cannot share that path. The owner of the backend migration removes it when P1 lands. Until then build and review the landing through a temporary re-export at `app/(redesign)/login/preview/page.tsx` or keep the landing as a component in `_landing/` rendered by `page.tsx`.

**`/` (signed out).** Signed-in visitors are sent to `/matches` (`useSession()`, then `router.replace(routes.matches)`; show the landing skeleton while the session loads, never a flash of the wrong page).

- Hero: h1 "Ask once. Your neighbors do the rest." (`PageHeader display` or own markup with `ayllo-display`). One large control: `VoiceOrb state="idle" size="md" label="Tell Ayllo what you need" hideText onPress={() => router.push(routes.talk)}` with the same words written next to it. Under it a quiet link "or type it" to `routes.ask`. Secondary `Button` "Give an item" to `routes.give`. Trust line: "Always free. Phone optional. Calls only if you opt in."
- Live demo beside the hero (below on mobile), built in code from `exampleDemo`: a `CaptionFeed` shows `exampleDemo.spoken` ("I need the calculus textbook for MAT 301."), then `exampleDemo.reply`, then a `MatchCard match={exampleDemo.match} animateIn distance={exampleDemo.distance}` slides in with "Fits because: calculus textbook · BMCC · 0.8 mi". Loop slowly, pause on hover and focus, and render the final frame only when reduced motion is on. Mark the demo `aria-hidden` and give it a text alternative.
- How it works, 3 steps: "Ask once" (say or type what you need), "Ayllo watches" (new posts are checked for you, with the reason and the distance), "Pick up nearby" (the giver chooses a neighbor, you agree on a public place).
- Safety strip: "Meet in a public place", "No addresses stored", "Report or block anyone", "Some items are not allowed".
- A short row of `ItemCard` from `exampleItems` (Example badge) linking to `routes.board`.
- States: loading (skeleton of the hero), no empty state, no error state needed (the page is static if the session fails).

**`/login`.** `Container size="narrow"`, a `Card`, `Tabs` "Sign in" and "Create account".

- Sign in: email, password, `Button` primary "Sign in". Under it "Email me a sign-in link" (magic link) using the same email field.
- Create account: first name, email, password (hint "At least 8 characters"), "Create account".
- Client functions: `signIn`, `signUp`, `sendMagicLink`, then `resetClientData()` and `router.replace(next)` where `next` is the `next` query (same-origin paths only, default `/matches`).
- States: submitting (Button `loading`), wrong credentials (inline `Notice tone="danger"` with the server message, focus moved to it), `needsConfirmation` ("Check your email. Open the link we sent to finish creating your account."), magic link sent ("If an account exists for this email, a sign-in link is on its way."), already signed in (redirect to `next`).
- Sign-out lives in the shell's avatar menu (done). On `/login?signedOut=1` show "You're signed out."
- Copy: "Welcome back", "New to Ayllo? Create an account", "Phone optional. Calls only if you opt in."

### P2. Ask and Talk to Ayllo

**Owns:** `app/(redesign)/ask/**` (includes `ask/talk/`).

**`/ask`.** Signed out: the page explains and offers "Sign in to ask" (`SignInGate`), because publishing needs an account.

- Two ways in: a large card "Talk to Ayllo" (to `routes.talk`) and the typed form below, "or type it".
- Typed form: What do you need (title, max `limits.title`), Details (optional), Neighborhood (prefilled from `user.area`, datalist from `useSession().places`), Pickup preference (prefilled with `DEFAULT_PICKUP`), First name (prefilled). Optional "Tidy my words" button when `aiAvailable`: `requestDraft(notes)`.
- Then the editable summary: `RequestCard` (not live) with an "Edit" action per field, a `Checkbox` "This is what I need. Post it." and `Button` primary "Post my request". Build with `buildDraft` and publish with `createListing(toListingPayload(draft))`. Then `refreshAfterChange()`, toast "Request posted. Ayllo is watching new posts for you." and `router.push(routes.matches)`.
- States: loading session, validation errors per field, publishing, banned item (400: `Notice tone="warning"` with the server message and `allowedInsteadCopy`), AI limit reached (429: "Ayllo's writing help is resting until tomorrow. You can still type your request."), success.

**`/ask/talk`, the signature screen.** The shell hides the tab bar and the footer on this route.

- `const talk = useTalk()`. Layout: centered column with `VoiceOrb state={talk.phase} label={talk.orbLabel} hint={talk.error ?? talk.status} onPress={talk.started ? talk.interrupt : () => talk.start()}`, `CaptionFeed captions={talk.captions}`, the always-visible text input ("Type your answer" with a Send `IconButton`), and the controls "Interrupt" (`talk.interrupt`) and "End" (`talk.end`). `RequestCard fields={talk.fields} live` on the side at 1280 px, below at 375 px.
- Before starting: `talk.needsArea` shows a one-field step "Which neighborhood are you in?" (then `talk.start({ area })`). Otherwise one button "Start talking" (`talk.start()`); browsers require this tap before audio.
- No speech recognition (`!talk.voiceSupported`, e.g. Firefox): the engine opens straight in typing mode by itself (same `talk.start()`); focus the text input and show the line "Your browser can't listen, so type your answers. Ayllo will still ask one question at a time."
- Microphone blocked (`talk.micBlocked`): orb in error state, "The microphone is blocked. Allow it in your browser, or type your answers."
- Refusal (`talk.refused`): the caption is shown as a kind warning by `CaptionFeed`; add `Notice` with `allowedInsteadCopy` and a "Ask for something else" button.
- Finished (`talk.finished` and `talk.draft`): the editable summary, same component as `/ask` (share it inside `app/(redesign)/ask/_components/`). Nothing is published without the checkbox and the button.
- States: loading session (`talk.loading`), signed out (`SignInGate`), AI off (set questions, same UI), AI needs sign-in (`talk.aiNeedsSignIn`), error turn (engine falls back to set questions and says so in a note caption), publish states as on `/ask`.
- Copy: the orb writes its own state name (Ready, Listening, Thinking, Speaking, Something went wrong); the line under it (`talk.status`) and the button name (`talk.orbLabel`) come from the engine. Do not rewrite them. Buttons: "Start talking", "Interrupt", "End", "Post my request", "Keep talking".

### P3. Matches and item page

**Owns:** `app/(redesign)/matches/**` (includes `matches/[id]/`), `app/(redesign)/item/**`.

**`/matches`.** `SignInGate title="Sign in to see your matches"`.

- `const { matches, unread, loading, error, refresh, markRead, dismiss, checkAgain } = useMatches()` and `useMine()` for needs and requests sent.
- Desktop (1024 px and up): list on the left (`MatchCard` with `selected`), the selected match on the right (the same detail component as `/matches/[id]`); the first match is selected by default and the URL becomes `/matches/[id]` when one is chosen. Mobile: list only, a tap opens `/matches/[id]`.
- Each `MatchCard`: `status={statusForMatch(match, requestForThatItem)}`. New matches (`!match.read`) carry the accent badge; call `markRead(match.id)` when the detail is opened.
- Header actions: `Button` primary "Ask for something" to `routes.ask`, quiet "Check again" (`checkAgain()`, toast "Checked. Nothing new yet." or "2 new matches").
- Empty: `EmptyState title="Nothing matches yet" description="Ayllo is watching new posts for you."` with, as children, the person's open needs (`mine.needs` with `StatusLine` at Asked) and "Close to what you asked for": a few `ItemCard` from `useListings()` in the person's area. If the person has no need at all: "Ask once and matches come to you" with "Tell Ayllo what you need".
- States: loading (`MatchCardSkeleton` x3), error (`EmptyState tone="error"`, "Try again"), validating (quiet "Checking for new matches" text, no spinner over content).

**`/matches/[id]`.** Photo gallery, title, "Fits because" reasons (`summarizeMatch(match).reasons` as chips), distance and neighborhood, giver first name, `StatusLine variant="full"`, what you asked for (`needItem(match.needTitle)`).

- Primary action by status: Matched: "I'm interested" (opens the interest section). Requested: "Waiting for Maya to choose" plus quiet "Withdraw" (`withdrawRequest`). Chosen or Pickup planned: the pickup plan text (`request.handoff`) in a `Notice tone="success"`. Given: "Picked up. Enjoy it."
- Quiet actions: "Not for me" (`dismiss(match.id)`, toast with Undo is not possible server-side, so confirm in a `Dialog`), overflow `Menu` with Report and Block.
- Calls: when `usePhoneProfile()` says calls are on and a job exists for this match (`useCallJobs(true)`), show `callSentence(job)` ("Ayllo is calling you about the grey chair"). Otherwise a quiet "Try a simulated call": a scripted 3-step demo in the page (intro, yes, no) with `VoiceOrb size="sm"` and `CaptionFeed`. It never places a real call. Label it "Simulation".
- Not found (dismissed, item gone): `EmptyState title="This match is no longer here"` with "Back to matches".

**`/item/[id]`.** Public page. `getListing(id)` (reads the board), fall back to `findExample(id)` for example ids and to `useMine()` for the person's own reserved or given item.

- `PhotoGallery`, title (h1), condition, neighborhood, `giverLine(item)`, pickup preference, `StatusLine` from `statusForPublicListing(item)` (or the person's own request status), primary "I'm interested".
- Interest section (inline, not a pop-up): "For which need?" `Select` of the person's open needs plus "Something new", first name, optional message (max 280), `Checkbox` "Ayllo may call me about this item" only if `canUseCalls(profile, "recipient")`. `sendInterest(item.id, payload)`. Success: "Your request is with Maya. Interest does not reserve the item: Maya chooses one neighbor."
- Plain note under the button: "Showing interest does not reserve the item."
- Own item: "This is your item" with "Manage it" to `/me/items/[id]`. Example item: `Notice` "This is an example. Post a real need and Ayllo will watch for it." and no interest button.
- Signed out: "Sign in to show interest" to `loginHref(routes.item(id))`.
- Report `Dialog`: `RadioPills` or radio list of `reportReasons`, optional details, "Send report" (`reportTarget`). Success toast "Thanks. We'll review it." Block `Dialog`: "Block Maya? You won't see each other's posts or requests." with danger `Button` "Block" (`blockUser`), then `refreshAfterChange()` and back to the board.
- States: loading (gallery and text skeletons), not found ("This item is no longer available" with "Browse the board" and "Ask for one like it"), error, reserved ("Chosen for another neighbor").

### P4. Board and Give

**Owns:** `app/(redesign)/board/**`, `app/(redesign)/give/**`.

**`/board`.** Public. `useListings()`. When the board has no real items, show `exampleListings` (they carry the Example badge) so the page is never empty in a demo.

- `PageHeader title="Board"` with description "Everything here is free. Can't find it? Ask once and Ayllo will watch for it."
- `Tabs` "Items to pick up" (kind offer) and "Neighbors asking" (kind request), with counts. Filters: search `Input` with the search icon, neighborhood `Select` ("All neighborhoods" plus the areas present), sort `Select` (Newest, A to Z). Keep the filters in the URL query so a filtered board is shareable.
- Grid: 2 columns at 375 px, 3 at 768 px, 4 at 1280 px. In each group of 7 items the first is `featured`. `ItemCard featured` sets its own spans (2 columns, and 2 rows from 768 px) and its photo fills the height, so the page only declares the grid columns (see the ItemCard block of the gallery). 4:5 photos, giver first. No Free badge.
- "Neighbors asking" uses the request variant of `ItemCard` (no photo) with a quiet "I have this" linking to `routes.give`.
- No result: `EmptyState title="Can't find it?" description="Ask once and Ayllo will watch for it."` with primary "Ask for it" to `routes.ask` (prefill the search text as `?item=`) and quiet "Clear filters".
- States: loading (`ItemCardSkeleton` grid of 8), error, empty tab, validating (no flicker: keep the cards).

**`/give`.** `SignInGate title="Sign in to give an item"`. Three steps on one page, each a `Section`, with a simple step indicator in text ("Step 1 of 3").

1. Photo first: a large drop area "Add a photo" with "Take a photo" (camera, `capture="environment"` input, no custom camera UI needed) and "Choose from your phone". Up to 4, first is the cover, reorder by "Make cover", remove. Compress to JPEG, 1400 px, in the browser. Errors: "That file isn't a photo", "This photo is too large even after shrinking".
2. Fewest fields: Title (placeholder "Calculus: Early Transcendentals, 8th edition"), Category (`Select`, prefilled by `guessCategory(title)`), Condition (`RadioPills` of `conditions`; hidden for food, which is sent as "Not applicable", and replaced by a `Notice` with `foodRuleCopy` and a required `Checkbox` "It is sealed, unopened and not past its date"), Neighborhood (prefilled), Pickup preference (prefilled "Public place, to be agreed privately"), First name (prefilled), optional Description. If `aiAvailable`: "Suggest details from the photo" (`suggestAttributes`), result shown as editable `Chip`s (`onEdit`, `onRemove`) for type, size, color, material; the person can add one by hand. `Checkbox` "Ayllo may call matching neighbors for me" only if `canUseCalls(profile, "giver")`.
3. Preview: the `ItemCard` as it will look on the board and the detail lines, then primary "Post item" (`createListing`). Success: a small success moment, toast "Posted. Neighbors who asked for this will see it.", `refreshAfterChange()`, then `routes.me`.

- Keep the draft across reloads (IndexedDB as the old app, or sessionStorage without photos) and offer "Continue your draft".
- States: empty (no photo yet), suggesting (chips skeleton), AI limit (429: hide the suggestion and say "Add details yourself, it takes a moment"), banned item (400 with `allowedInsteadCopy`), validation, publishing, success.

### P5. Me: my items and my needs

**Owns:** `app/(redesign)/me/page.tsx`, `app/(redesign)/me/_components/**`, `app/(redesign)/me/items/**`, `app/(redesign)/me/needs/**`. Does not create `app/(redesign)/me/layout.tsx` and does not touch `me/settings/`.

Every page: `SignInGate`, `PageHeader title="My corner"` with description from `areaLine(user)`, then `<MeNav waitingRequests={...} openNeeds={...} />`. Data: `useMine()`.

**`/me` (My items).** A list of `Card`s, one per listing, newest first: thumbnail (`Photo ratio="1/1"`), title, `StatusLine variant="compact"` from `statusForListing(listing, incomingForIt)`, and the line "2 neighbors asked" when requests wait. Each links to `/me/items/[id]`. Primary action in the header: "Give an item".

- Empty: `EmptyState title="You haven't given anything yet" description="Post one item. Ayllo shows it to neighbors who asked for it."` with "Give an item".
- Given items are grouped under "Given" at the bottom.

**`/me/items/[id]`.** `PageHeader back={{ href: "/me", label: "My items" }}`.

- Requests waiting: one card per incoming request with `Avatar`, first name, what they need, their message, time left (`timeLeft(request.expiresAt)`), and `Button` primary "Choose Sam" (`chooseNeighbor(listingId, requestId)`). Copy above: "Choose one neighbor. The others are told kindly once the item is given."
- Chosen: who was chosen, then the pickup plan: a `Textarea` prefilled with the public-place template ("Day and time:", "Agreed public pickup spot:", "Landmark and lifting help:"), "Save pickup plan" (`savePickupPlan`). Hint: "Only you and Sam see this. Meet in a public place. Never share an address."
- "Release" (quiet, `releaseListing`) with a `Dialog`: "Release this item? Sam is told and it goes back on the board."
- "Confirm given" (primary once a plan exists, `confirmGiven`) with a `Dialog`: "Did Sam pick it up? This closes the item for everyone." On success play the small success moment and toast "Given. Thank you for giving."
- `Toggle` "Ayllo may call matching neighbors about this item" (`setListingCalls`) only if `canUseCalls(profile, "giver")`.
- States: loading, not found, no request yet ("No one has asked yet. Ayllo shows your item to neighbors who need it."), each mutation loading and error.

**`/me/needs` (My needs).** Two sections.

- "What I asked for": one `Card` per need with the item (`needItem(need.title)`), `StatusLine` from `statusForNeed(need, { matches, requests })`, the details as `Chip`s, and actions: "See matches" (to `routes.matches`), "Edit details" (`saveNeedDetails`, inline form: neighborhood, description, attributes), "I got this elsewhere" (`markNeedFulfilled`), "Stop looking" (`cancelNeed`, `Dialog`), "Ask again" on closed needs (`reopenNeed`), `Toggle` "Ayllo may call me when it finds a match" (`setNeedCalls`) only if calls are available.
- "Requests I sent": one row per request with the item, `StatusLine` from `statusForRequest(request)`, the pickup plan when chosen, and "Withdraw" (`withdrawRequest`) while pending.
- Empty: `EmptyState title="You haven't asked for anything yet" description="Ask once. Ayllo checks every new post for you."` with primary "Tell Ayllo what you need" (`routes.talk`) and quiet "or type it" (`routes.ask`).

### P6. Settings

**Owns:** `app/(redesign)/me/settings/**`.

`SignInGate`, `PageHeader title="My corner"`, `<MeNav />`, then four `Section`s on one page (anchors `#area`, `#phone`, `#calls`, `#blocked`), each in a `Card`. `Container size="narrow"` inside the page is fine.

- **My area.** Neighborhood `Input` with datalist from `useSession().places`, radius `RadioPills` from `radiusChoices` with `radiusShortLabel` ("Neighborhood only", "1 mi", "3 mi", "5 mi", "10 mi"). A campus ("BMCC", "City College"...) is a valid area. "Save my area" (`saveArea`), then `refreshSession()` and `refreshAfterChange()`. Success toast "Saved. Ayllo is checking your matches again." Hint: "We never store an address, only your neighborhood."
- **Phone and calls.** `usePhoneProfile()`. Lead: "Phone optional. Calls only if you opt in." States: service off (`Notice`: "Calls are off on this version of Ayllo. You can still try a simulated call from any match."), no number (first name, phone `Input type="tel"`, `Checkbox` consent "Text me a code to check this number", "Send code" with `startVerification`), code sent (6-digit `Input inputMode="numeric" autoComplete="one-time-code"`, "Check code" with `checkVerification`, "Use another number"), verified (masked number, three `Toggle`s: "Call me when Ayllo finds a match for me" (recipientConsent), "Call neighbors about items I give" (giverConsent), "Pause all calls" (paused), saved with `savePhonePreferences`; "Remove my number" with a danger `Dialog` and `removePhoneNumber`). Never place a real call or send an SMS while reviewing: use fixture mode.
- **Call history.** `useCallJobs(anyInProgress)`. Rows with the item, `callSentence(job)`, time (`relativeTime`), and "Try again" (`retryCall`) when `canRetryCall(job)`. Empty: "No calls yet. Calls only happen if you turn them on."
- **Blocked users.** `useBlocks()`. Rows with the label and "Unblock" (`unblockUser`, then `refresh()`). Empty: "You haven't blocked anyone."
- **Account.** Email (read only), "Sign out" (`signOutAndReset()`, then `router.push("/")`).
- States for every section: loading skeleton, error with "Try again", saving, saved.

### Order and dependencies

All six packages can start at once. Links between packages use `routes`, so a page can link to a route that another package has not delivered yet. Shared pieces that two packages need are already in the foundation: `MeNav` (P5 and P6), `SignInGate`, `PageHeader`, `StatusLine`, the summary types in `lib/client/talk/draft.ts`.

---

## 5. The unified status line

One line everywhere: **Asked, Matched, Requested, Chosen, Pickup planned, Given.** Never invent another status word. Get the step from `lib/client/status.ts` and draw it with `StatusLine` (`<StatusLine {...statusProps(info)} />`).

| What the API says | Step | Sentence shown | Function |
| --- | --- | --- | --- |
| need `open`, no match | Asked | "Ayllo is watching new posts for you" | `statusForNeed` |
| a match exists for the need | Matched | "2 matches are waiting for you" (need), "Matched. Tell the giver you are interested" (match) | `statusForNeed`, `statusForMatch` |
| request `pending` | Requested | "Waiting for the giver to choose" (seeker), "Andre is interested" (giver) | `statusForRequest`, `statusForIncomingRequest` |
| request `accepted`, no pickup plan | Chosen | "You were chosen. The giver is adding a pickup plan" (seeker), "You chose Andre. Add a pickup plan" (giver) | same |
| request `accepted` with `handoff` | Pickup planned | "Pickup planned. Check the plan before you head out" (seeker), "Pickup planned with Andre" (giver) | same |
| request `completed`, listing `given`, need `fulfilled` | Given | "Given. Enjoy it", "Given to Andre", "Given. This need is covered" | all |
| listing `available`, no request (giver) | none yet | "On the board" | `statusForListing` |
| listing `available` with pending requests (giver) | Requested | "2 neighbors are interested" | `statusForListing` |
| listing `reserved`, no handoff (giver) | Chosen | "Reserved for Wei. Add a pickup plan" | `statusForListing` |
| listing `reserved` with handoff (giver) | Pickup planned | "Pickup planned with Wei" | `statusForListing` |
| public listing `available`, `reserved`, `given` | none, Chosen, Given | "Available", "Reserved for a neighbor", "Given" | `statusForPublicListing` |
| match whose item is `reserved` or `given` | Matched, stopped | "Reserved for another neighbor", "This item has been given" | `statusForMatch` |
| call job queued, starting, calling, ringing | Matched | from `callSentence(job)` | `statusForCall` |
| call job accepted, transferring, pickup_pending | Chosen | from `callSentence(job)` | `statusForCall` |
| call job completed | Given | from `callSentence(job)` | `statusForCall` |
| call job declined, no_answer, failed, cancelled | Matched, stopped | from `callSentence(job)` | `statusForCall` |
| request covered, need_closed, blocked, expired, withdrawn, unavailable | Requested, stopped | one sentence per state | `statusForRequest` |
| need `cancelled` | Asked, stopped | "Closed" | `statusForNeed` |

A stopped line is drawn muted with its sentence. The exact sentences are produced by the functions: do not rewrite them in pages.
