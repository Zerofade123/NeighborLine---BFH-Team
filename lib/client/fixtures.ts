/*
  DEVELOPMENT FIXTURES. Not demo content for real people: see examples.ts for that.
  Realistic data in the exact shapes of the API, for the component gallery (/dev/components),
  for fixture mode (lib/client/fixture-mode.ts) and for tests. One test-data row is included on
  purpose, to prove that hideTestData keeps it off the screen.
*/
import type {
  Block,
  CallJob,
  Listing,
  Match,
  Mine,
  Need,
  PhoneProfileResult,
  RequestView,
  Session,
  VoiceConfig,
} from "./types.ts";

const HOUR = 3_600_000;

export const fixturePlaces = [
  "Harlem", "East Harlem", "Morningside Heights", "Washington Heights", "Upper West Side", "Astoria",
  "Long Island City", "Jackson Heights", "Bushwick", "Williamsburg", "Park Slope", "Crown Heights",
  "Flatbush", "Sunset Park", "Mott Haven", "Fordham", "St George",
  // CUNY campuses, offered as areas next to the neighborhoods.
  "BMCC", "Hunter College", "Brooklyn College", "Queens College", "City College",
];

export const fixtureSession: Session = {
  user: { name: "Maya", email: "maya@example.com", area: "Harlem", radius: 3 },
  aiAvailable: true,
  places: fixturePlaces,
};

export const fixtureGuestSession: Session = { user: null, aiAvailable: true, places: fixturePlaces };

export interface Fixtures {
  listings: Listing[];
  matches: Match[];
  mine: Mine;
  blocks: Block[];
  phone: PhoneProfileResult;
  calls: CallJob[];
}

function listing(id: string, fields: Partial<Listing> & Pick<Listing, "title" | "description" | "category" | "area" | "name">, now: number, hoursAgo: number): Listing {
  return {
    id,
    kind: "offer",
    condition: "Good",
    pickup: "Pickup to be agreed privately.",
    attributes: {},
    photos: [],
    status: "available",
    createdAt: now - hoursAgo * HOUR,
    mine: false,
    ...fields,
  };
}

/** Build a fresh, mutable copy of the fixtures. `now` anchors every timestamp. */
export function buildFixtures(now: number = Date.now()): Fixtures {
  const chair = listing("lst-chair", {
    title: "Grey reading chair",
    description: "Woven grey fabric with solid wooden legs. Comfortable for long study sessions. Smoke-free home, no wobble.",
    category: "furniture",
    area: "Morningside Heights",
    name: "Priya",
    pickup: "Weekday evenings after 6. Meet in the lobby.",
    photos: ["/images/chair.jpg", "/demo/chair-back.jpg", "/demo/chair-legs.jpg"],
    attributes: { objectType: "chair", color: "grey", material: "wood" },
  }, now, 1);
  const sofa = listing("lst-sofa", {
    title: "Green velvet sofa, three seats",
    description: "Deep green velvet, about 84 inches wide. One small mark on the left arm.",
    category: "furniture",
    area: "Astoria",
    name: "Daniel",
    pickup: "Saturday morning. Third floor with an elevator, bring a friend.",
    photos: ["/images/sofa.jpg", "/demo/sofa-arm.jpg"],
    attributes: { objectType: "sofa", color: "green", size: "large" },
  }, now, 4);
  const textbook = listing("lst-textbook", {
    title: "Calculus: Early Transcendentals, 8th edition",
    description: "The textbook for Calculus I (MAT 301). A little highlighting in chapters 2 and 3, no missing pages. The online access code has been used.",
    category: "books",
    area: "City College",
    name: "Amira",
    pickup: "Weekdays between classes, by the main gate on Convent Avenue.",
    photos: ["/demo/textbook.svg"],
    attributes: { objectType: "book" },
  }, now, 1);
  const pantry = listing("lst-pantry", {
    title: "Sealed pantry box: rice, beans, pasta",
    description: "Shelf-stable food, all sealed and unopened: two bags of rice, four cans of black beans, three boxes of pasta, oatmeal. Every best-by date is in 2027.",
    category: "food",
    condition: "Not applicable",
    area: "Hunter College",
    name: "Grace",
    pickup: "Tuesday or Thursday afternoon, in the lobby of the West Building.",
    photos: ["/demo/pantry-box.svg"],
  }, now, 3);
  const calculator = listing("lst-calculator", {
    title: "TI-84 Plus graphing calculator",
    description: "Works perfectly, with fresh batteries and the slide cover. Good for precalculus and statistics.",
    category: "electronics",
    area: "BMCC",
    name: "Daniel",
    pickup: "Any weekday before 5 pm, at the library entrance at 199 Chambers Street.",
    photos: ["/demo/calculator.svg"],
  }, now, 5);
  const books = listing("lst-books", {
    title: "Poetry paperback and a blank notebook",
    description: "Read once. The notebook is unused, dotted pages.",
    category: "books",
    condition: "Like new",
    area: "Jackson Heights",
    name: "Amira",
    photos: ["/images/books.jpg"],
  }, now, 8);
  const shirts = listing("lst-shirts", {
    title: "Everyday T-shirts, size M",
    description: "Eight plain cotton T-shirts in white, black, red and mustard. Washed and folded.",
    category: "clothing",
    area: "Bushwick",
    name: "Chris",
    photos: ["/images/clothing.jpg"],
  }, now, 19);
  const trowel = listing("lst-trowel", {
    title: "Hand trowel and pruning snips",
    description: "Enough to start a window box or a community garden plot.",
    category: "garden",
    condition: "Well-loved",
    area: "Park Slope",
    name: "Rosa",
    photos: ["/images/plant.jpg"],
  }, now, 27);
  const stool = listing("lst-stool", {
    title: "Wooden desk chair with armrests",
    description: "Sturdy desk chair, light oak. The seat cushion is removable and washable.",
    category: "furniture",
    area: "East Harlem",
    name: "Tomás",
    photos: ["/demo/chair-back.jpg", "/demo/chair-legs.jpg"],
    attributes: { objectType: "chair", material: "wood" },
  }, now, 30);
  const askCoat = listing("lst-ask-coat", {
    kind: "request",
    title: "Looking for a winter coat, size M",
    description: "I’m looking for a winter coat, size M. Warm matters more than style.",
    category: "clothing",
    condition: "Not applicable",
    area: "Brooklyn College",
    name: "Jo",
  }, now, 6);
  const askPhone = listing("lst-ask-phone", {
    kind: "request",
    title: "Looking for a laptop for classes",
    description: "I’m looking for a laptop for classes. Anything that runs a browser and a word processor would get me through the semester.",
    category: "electronics",
    condition: "Not applicable",
    area: "Queens College",
    name: "Sam",
  }, now, 11);
  const testRow = listing("lst-qa", {
    title: "QA chair — local only",
    description: "test listing for ownership and status checks.",
    category: "furniture",
    area: "QA neighborhood",
    name: "QA",
    photos: ["/images/chair.jpg"],
  }, now, 2);

  // Maya's own posts.
  const mySofa = listing("my-sofa", {
    title: "Two-seat loveseat, teal",
    description: "Compact loveseat that fits a studio. Firm cushions, removable covers.",
    category: "furniture",
    area: "Harlem",
    name: "Maya",
    mine: true,
    handoff: "",
    callOptIn: false,
    pickup: "Weekends. Ground floor, one step.",
    photos: ["/demo/sofa-arm.jpg", "/images/sofa.jpg"],
  }, now, 20);
  const myBooks = listing("my-books", {
    title: "Stack of paperbacks",
    description: "Six novels and two poetry collections, all in good shape.",
    category: "books",
    area: "Harlem",
    name: "Maya",
    mine: true,
    status: "reserved",
    handoff: "Saturday at 2 pm, by the entrance of the Harlem Library on 124th Street. I will bring the books in a tote bag.",
    callOptIn: false,
    photos: ["/images/books.jpg"],
  }, now, 50);
  const myShirts = listing("my-shirts", {
    title: "Box of T-shirts, size S",
    description: "Ten shirts, washed.",
    category: "clothing",
    area: "Harlem",
    name: "Maya",
    mine: true,
    status: "given",
    handoff: "",
    callOptIn: false,
    photos: ["/images/clothing.jpg"],
  }, now, 200);
  const myAsk = listing("my-ask-chair", {
    kind: "request",
    title: "Looking for a study chair",
    description: "I’m looking for a study chair. My room is small, so something compact would be perfect.",
    category: "furniture",
    condition: "Not applicable",
    area: "Harlem",
    name: "Maya",
    mine: true,
    handoff: "",
    callOptIn: false,
  }, now, 26);

  const needs: Need[] = [
    { id: "need-textbook", title: "Looking for a calculus textbook", category: "books", area: "Harlem", description: "I’m looking for a calculus textbook. Calculus: Early Transcendentals, 8th edition, for MAT 301.", attributes: { objectType: "book" }, callOptIn: false, status: "open", reservedListingId: null },
    { id: "need-calculator", title: "Looking for a graphing calculator", category: "electronics", area: "Harlem", description: "I’m looking for a graphing calculator. A TI-84 or similar, for precalculus.", attributes: {}, callOptIn: false, status: "open", reservedListingId: null },
    { id: "need-chair", title: "Looking for a study chair", category: "furniture", area: "Harlem", description: "I’m looking for a study chair. My room is small, so something compact would be perfect.", attributes: { objectType: "chair", size: "small" }, callOptIn: false, status: "open", reservedListingId: null },
    { id: "need-coat", title: "Looking for a winter coat", category: "clothing", area: "Harlem", description: "I’m looking for a winter coat. Size M, any color.", attributes: { objectType: "coat" }, callOptIn: false, status: "open", reservedListingId: null },
    { id: "need-desk", title: "Looking for a small desk", category: "furniture", area: "Harlem", description: "I’m looking for a small desk. A narrow one would fit my room.", attributes: { objectType: "desk", size: "small" }, callOptIn: true, status: "reserved", reservedListingId: "lst-desk" },
    { id: "need-lamp", title: "Looking for a reading lamp", category: "furniture", area: "Harlem", description: "I’m looking for a reading lamp.", attributes: { objectType: "lamp" }, callOptIn: false, status: "fulfilled", reservedListingId: null },
  ];

  const request = (id: string, fields: Partial<RequestView> & Pick<RequestView, "listingId" | "title" | "name" | "message" | "state">): RequestView => ({
    id,
    status: "available",
    accepted: fields.state === "accepted" || fields.state === "completed",
    needId: null,
    needTitle: null,
    expiresAt: now + 30 * HOUR,
    canApprove: fields.state === "pending",
    handoff: "",
    ...fields,
  });

  const mine: Mine = {
    listings: [mySofa, myBooks, myAsk, myShirts],
    needs,
    requests: [
      request("req-sent-chair", { listingId: "lst-stool", title: "Wooden desk chair with armrests", name: "Maya", message: "Hi Tomás! This would be perfect for my desk. I can come by any evening this week.", state: "pending", needId: "need-chair", needTitle: "Looking for a study chair" }),
      request("req-sent-desk", { listingId: "lst-desk", title: "Narrow oak desk", name: "Maya", message: "Hello! I have a small room and this desk is exactly the right size.", state: "accepted", status: "reserved", needId: "need-desk", needTitle: "Looking for a small desk", handoff: "Sunday at 11 am, in front of the Astoria Boulevard station, north exit. Lena will bring the desk in two parts." }),
      request("req-sent-lamp", { listingId: "lst-lamp", title: "Brass reading lamp", name: "Maya", message: "Could I pick this up on Friday?", state: "expired", needId: "need-lamp", needTitle: "Looking for a reading lamp", expiresAt: now - 20 * HOUR }),
    ],
    incoming: [
      request("req-in-1", { listingId: "my-sofa", title: "Two-seat loveseat, teal", name: "Andre", message: "Hi Maya, I just moved into a studio on 138th and this would be my first sofa. I can pick it up Saturday with a friend.", state: "pending", needTitle: "A small sofa for my studio", needId: "n-andre", expiresAt: now + 41 * HOUR }),
      request("req-in-2", { listingId: "my-sofa", title: "Two-seat loveseat, teal", name: "Lucía", message: "Hello! Looking for a loveseat for my mother’s apartment. Sunday morning works for us.", state: "pending", needTitle: "Loveseat for my mom", needId: "n-lucia", expiresAt: now + 12 * HOUR }),
      request("req-in-3", { listingId: "my-books", title: "Stack of paperbacks", name: "Wei", message: "I run a little free library on my block and these would go straight on the shelf.", state: "accepted", status: "reserved", needTitle: "Books for a little free library", needId: "n-wei", handoff: myBooks.handoff ?? "" }),
    ],
    pledges: [],
  };

  const matches: Match[] = [
    { id: "match-textbook", needId: "need-textbook", needTitle: "Looking for a calculus textbook", score: 91, label: "Strong match", reason: "Matching book · about 1 mi away, within 3 mi · giver describes condition as good", read: false, createdAt: now - 1 * HOUR, item: textbook },
    { id: "match-1", needId: "need-chair", needTitle: "Looking for a study chair", score: 86, label: "Strong match", reason: "Matching chair · about 1 mi away, within 3 mi · giver describes condition as good", read: false, createdAt: now - 1 * HOUR, item: chair },
    { id: "match-2", needId: "need-chair", needTitle: "Looking for a study chair", score: 79, label: "Strong match", reason: "Matching chair · about 1 mi away, within 3 mi · giver describes condition as good", read: true, createdAt: now - 30 * HOUR, item: stool },
    { id: "match-3", needId: "need-coat", needTitle: "Looking for a winter coat", score: 58, label: "Possible match", reason: "Shared item details · same neighborhood · giver describes condition as good", read: false, createdAt: now - 3 * HOUR, item: listing("lst-coat", { title: "Wool winter coat, size M", description: "Charcoal wool coat, fully lined. Worn two winters.", category: "clothing", area: "Harlem", name: "Grace", photos: ["/images/clothing.jpg"] }, now, 3) },
    { id: "match-qa", needId: "need-chair", needTitle: "Looking for a study chair", score: 60, label: "Possible match", reason: "QA match · same neighborhood", read: false, createdAt: now - 2 * HOUR, item: testRow },
  ];

  const config: VoiceConfig = { enabled: false, verificationReady: false, demoVerification: false, mode: "off", trialMode: false, message: "Phone calls are switched off. You can still try a simulated call." };

  return {
    listings: [textbook, chair, pantry, calculator, askCoat, sofa, books, askPhone, shirts, mySofa, myAsk, trowel, stool, testRow],
    matches,
    mine,
    blocks: [{ id: "block-1", label: "Jordan", created_at: now - 90 * HOUR }],
    phone: {
      config,
      profile: { firstName: "Maya", verified: false, phoneMasked: "", pendingMasked: "", hasPending: false, recipientConsent: false, giverConsent: false, paused: true },
    },
    calls: [
      { id: "call-1", listingId: "lst-chair", needId: "need-chair", title: "Grey reading chair", needTitle: "Looking for a study chair", role: "recipient", status: "ringing", matchReason: "Matching chair · about 1 mi away, within 3 mi", outcome: null, attempts: 1, updatedAt: now - 60_000 },
      { id: "call-2", listingId: "lst-desk", needId: "need-desk", title: "Narrow oak desk", needTitle: "Looking for a small desk", role: "recipient", status: "pickup_pending", matchReason: "Matching desk · about 2 mi away, within 3 mi", outcome: "accepted", attempts: 1, updatedAt: now - 26 * HOUR },
      { id: "call-3", listingId: "my-sofa", needId: "n-andre", title: "Two-seat loveseat, teal", needTitle: "A small sofa for my studio", role: "giver", status: "no_answer", matchReason: "Matching sofa · same neighborhood", outcome: "no_answer", attempts: 1, updatedAt: now - 5 * HOUR },
    ],
  };
}
