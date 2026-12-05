# Giving and requesting flows

The existing colors, typography, cards and controls are retained. General sign-in and the logo open Browse; explicit sign-in return paths still continue the action the person started.

Both Give an item and Request an item are visible in the header and landing page. On phones the ambiguous plus sheet is removed. Navigation is Browse, Matches and My activity. My activity has Giving, Requesting and Settings.

Request an item accepts talking or typing and requires review and explicit confirmation before publication. Publishing a need opens Requesting, where posted needs are separated from requests sent to specific givers. Posting a need or sending interest never reserves inventory. Matches remain suggestions until a giver accepts.

Giving keeps photos. After publishing, the confirmation stays visible until the person chooses to continue to their activity. It explains that the next step is to review eligible recipients.

Next-step guidance derives from the existing server states. Givers wait for interest, choose one eligible recipient, arrange pickup and mark given only after collection. Recipients review suggestions, ask a giver, await acceptance and follow the private pickup plan. Stopped and completed records show outcomes rather than active pickup instructions. The existing atomic reservation and duplicate-need rules are unchanged.

The Ayllo logo uses two connected homes and the existing forest and gold palette. Header, footer, sign-in and favicon use the same mark.

Validation: npm run test:flow, npm run test:talk, npx tsc --noEmit and npm run build. Live provider activation and credentials are outside this UI change. Vercel preview testing requires the connected Vercel project and its deployment URL; a local build does not establish that a hosted deployment passed.
