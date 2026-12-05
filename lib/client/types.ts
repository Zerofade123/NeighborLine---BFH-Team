/*
  Shapes of everything the browser exchanges with the Ayllo HTTP API.
  Read from app/api/[...path]/route.ts, lib/community/api.ts and lib/voice/api.ts,
  and from the contract in docs/rebuild-plan.md. Types only: no runtime code here.
*/

// ---- Shared vocabulary ----

export type CategoryId =
  | "furniture"
  | "electronics"
  | "clothing"
  | "books"
  | "food"
  | "kitchen"
  | "kids"
  | "garden"
  | "other";

export type ListingKind = "offer" | "request";
export type ListingStatus = "available" | "reserved" | "given";
export type Condition = "Like new" | "Good" | "Well-loved" | "Not applicable";

/** Miles a person will travel for a pickup. 0 means "my neighborhood only". */
export type Radius = 0 | 1 | 3 | 5 | 10;

/** Optional matching details. Empty string means "not specified". */
export interface Attributes {
  objectType: string;
  size: string;
  color: string;
  material: string;
  condition: string;
}

// ---- Session and account ----

export interface SessionUser {
  /** First name, for display only. */
  name: string;
  email: string;
  /** Neighborhood saved in My area. Empty until the person sets it. */
  area: string;
  radius: Radius;
}

export interface Session {
  user: SessionUser | null;
  /** True when the server has an AI provider configured. */
  aiAvailable: boolean;
  /** Natural AI-generated speech configured for this signed-in session. */
  naturalVoiceAvailable?: boolean;
  /** NYC neighborhoods Ayllo can place on the map, for the neighborhood datalist. */
  places: string[];
}

export interface Profile {
  area: string;
  radius: Radius;
}

export interface SignInPayload {
  email: string;
  password: string;
}

export interface SignUpPayload extends SignInPayload {
  name: string;
}

export interface SignUpResult {
  ok: boolean;
  /** True when the person must click the link in a confirmation email first. */
  needsConfirmation: boolean;
}

export interface Ok {
  ok: boolean;
}

// ---- Listings (items to pick up and public requests) ----

export interface Listing {
  id: string;
  title: string;
  description: string;
  category: CategoryId;
  kind: ListingKind;
  condition: Condition;
  /** Neighborhood only, never an address. */
  area: string;
  pickup: string;
  attributes: Partial<Attributes>;
  /** URLs. Requests have none. */
  photos: string[];
  status: ListingStatus;
  createdAt: number;
  /** True when the signed-in person posted it. */
  mine: boolean;
  /** Giver's (or asker's) first name. */
  name: string;
  /** Private pickup plan. Only present on the owner's own listings. */
  handoff?: string;
  /** Automatic phone introductions allowed. Only present on the owner's own listings. */
  callOptIn?: boolean;
  /** Client-side flag: a demo card from lib/client/examples.ts, never sent by the API. */
  sample?: boolean;
}

export interface CreateListingPayload {
  kind: ListingKind;
  title: string;
  description: string;
  category: CategoryId;
  condition: Condition;
  name: string;
  area: string;
  pickup: string;
  /** JPEG data URLs ("data:image/jpeg;base64,…"), 1 to 4 for an offer, none for a request. */
  photos: string[];
  attributes?: Attributes;
  callOptIn?: boolean;
}

export interface CreateListingResult {
  listing: Listing;
}

// ---- Interest requests ----

/**
 * Where one interest request stands.
 * pending: waiting for the giver · accepted: the giver chose this neighbor · completed: given ·
 * covered: the same need was reserved elsewhere · need_closed: the need was fulfilled or cancelled ·
 * blocked · expired (48 h) · withdrawn · unavailable: the listing left the board.
 */
export type RequestState =
  | "pending"
  | "accepted"
  | "completed"
  | "covered"
  | "need_closed"
  | "blocked"
  | "expired"
  | "withdrawn"
  | "unavailable";

export interface RequestView {
  id: string;
  listingId: string;
  /** Listing title. */
  title: string;
  /** First name of the neighbor who asked. */
  name: string;
  message: string;
  /** Listing status at read time. */
  status: ListingStatus;
  accepted: boolean;
  state: RequestState;
  needId: string | null;
  needTitle: string | null;
  expiresAt: number;
  /** True while the giver can still choose this neighbor. */
  canApprove: boolean;
  /** Private pickup plan, only when this request was accepted. */
  handoff: string;
}

export interface InterestPayload {
  /** First name shown to the giver. */
  name: string;
  /** 5 to 600 characters. No phone numbers or addresses. */
  message: string;
  /** An existing open need id, or "new" together with needTitle. Omit when answering a public request. */
  needId?: string;
  needTitle?: string;
  callOptIn?: boolean;
}

export interface InterestResult {
  ok: boolean;
  needId: string | null;
}

// ---- Needs ----

export type NeedStatus = "open" | "reserved" | "fulfilled" | "cancelled";

export interface Need {
  id: string;
  title: string;
  category: CategoryId;
  area: string;
  description: string;
  attributes: Partial<Attributes>;
  callOptIn: boolean;
  status: NeedStatus;
  reservedListingId: string | null;
}

export interface NeedDetailsPayload {
  area: string;
  description: string;
  attributes: Attributes;
}

export interface Pledge {
  id: string;
  target: string;
  amount: number;
  createdAt: number;
}

/** GET /api/mine: everything in My corner. */
export interface Mine {
  listings: Listing[];
  /** Interest requests the person sent. */
  requests: RequestView[];
  /** Interest requests on the person's own listings. */
  incoming: RequestView[];
  needs: Need[];
  /** Legacy demo pledges. Not shown in the redesign. */
  pledges: Pledge[];
}

// ---- Matches ----

export type MatchLabel = "Strong match" | "Possible match";

export interface Match {
  id: string;
  needId: string;
  needTitle: string;
  /** Relevance score, 50 to 97. Not a probability: never show it as a percentage. */
  score: number;
  label: MatchLabel;
  /** Parts joined with " · ", e.g. "Matching chair · about 2 mi away, within 3 mi · matching color: grey". */
  reason: string;
  read: boolean;
  createdAt: number;
  item: Listing;
}

export interface MatchesResult {
  matches: Match[];
  unread: number;
  delivery: "in-app";
  aiSuggestionsAvailable: boolean;
}

// ---- AI help (enrichment) ----

export interface TalkFields {
  item: string;
  details: string;
  area: string;
  pickup: string;
  name: string;
}

export interface ConversationTurnPayload {
  /** What the person just said or typed. Up to 1000 characters. */
  answer: string;
  /** The question Ayllo asked. Up to 350 characters. */
  question: string;
  fields: TalkFields;
  /** 0 to 7. */
  turn: number;
  /** Earlier questions and answers, oldest first. Up to 14. */
  history: { q: string; a: string }[];
}

export interface ConversationTurn {
  question: string;
  ready: boolean;
  fields: TalkFields;
}

export interface ConversationTurnResult {
  available: boolean;
  /** null when AI is off or could not answer: fall back to the set questions. */
  turn: ConversationTurn | null;
  message: string;
}

export interface RequestDraftResult {
  available: boolean;
  draft: { title: string; description: string } | null;
  message: string;
}

export interface AttributeSuggestionPayload {
  title: string;
  description: string;
  /** Cover photo as a JPEG data URL. Optional. */
  photo?: string;
}

export interface AttributeSuggestionResult {
  available: boolean;
  attributes: Attributes | null;
  message: string;
}

// ---- Safety ----

export type SafetyTargetType = "listing" | "request";
export type ReportReason = "unsafe_item" | "misleading" | "harassment" | "spam" | "other";

export interface ReportPayload {
  targetType: SafetyTargetType;
  targetId: string;
  reason: ReportReason;
  details?: string;
}

export interface ReportResult {
  ok: boolean;
  message: string;
}

export interface BlockPayload {
  targetType: SafetyTargetType;
  targetId: string;
}

export interface Block {
  id: string;
  /** First name of the blocked neighbor. */
  label: string;
  created_at: number;
}

// ---- Phone and calls ----

export interface VoiceConfig {
  /** True when real calls can be placed. */
  enabled: boolean;
  verificationReady?: boolean;
  demoVerification?: boolean;
  mode: string;
  trialMode?: boolean;
  /** Plain-language service status written by the server. */
  message: string;
}

export interface PhoneProfile {
  firstName: string;
  verified: boolean;
  /** e.g. "+1 ••• ••• 0123". The full number never reaches the browser. */
  phoneMasked: string;
  pendingMasked: string;
  hasPending: boolean;
  /** "Call me when something matches my need." */
  recipientConsent: boolean;
  /** "Let interested neighbors connect with me." */
  giverConsent: boolean;
  paused: boolean;
}

export interface PhoneProfileResult {
  config: VoiceConfig;
  profile: PhoneProfile;
}

export interface PhonePreferencesPayload {
  firstName: string;
  recipientConsent: boolean;
  giverConsent: boolean;
  paused: boolean;
}

export interface VerificationPayload {
  firstName: string;
  /** With country code, e.g. "+1 212 555 0123". */
  phone: string;
  verificationConsent: true;
}

export interface VerificationResult {
  ok: boolean;
  /** True in demo mode, where the test number is trusted without a text. */
  verified?: boolean;
  phoneMasked: string;
  message?: string;
}

export type CallJobStatus =
  | "queued"
  | "starting"
  | "calling"
  | "ringing"
  | "accepted"
  | "transferring"
  | "pickup_pending"
  | "declined"
  | "no_answer"
  | "failed"
  | "cancelled"
  | "completed";

export interface CallJob {
  id: string;
  listingId: string;
  needId: string;
  /** Listing title. */
  title: string;
  needTitle: string;
  role: "giver" | "recipient";
  status: CallJobStatus;
  matchReason: string;
  outcome: string | null;
  attempts: number;
  updatedAt: number;
}

export interface CallJobsResult {
  config: Pick<VoiceConfig, "enabled" | "mode" | "message">;
  jobs: CallJob[];
}
