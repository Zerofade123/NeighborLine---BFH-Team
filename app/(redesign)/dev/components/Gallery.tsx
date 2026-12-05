"use client";

import { useState, type ReactNode } from "react";

import { AppShellView } from "@/components/ayllo/AppShell";
import { Avatar } from "@/components/ayllo/Avatar";
import { Badge, CountBadge } from "@/components/ayllo/Badge";
import { Button, IconButton } from "@/components/ayllo/Button";
import { CaptionFeed } from "@/components/ayllo/CaptionFeed";
import { Card, Notice } from "@/components/ayllo/Card";
import { Chip } from "@/components/ayllo/Chip";
import { Checkbox, RadioPills, Toggle } from "@/components/ayllo/Choice";
import { Dialog, Sheet } from "@/components/ayllo/Dialog";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Field } from "@/components/ayllo/Field";
import { Icon, iconNames } from "@/components/ayllo/Icon";
import { Input, Select, Textarea } from "@/components/ayllo/Input";
import { ItemCard } from "@/components/ayllo/ItemCard";
import { Logo } from "@/components/ayllo/Logo";
import { MatchCard } from "@/components/ayllo/MatchCard";
import { Menu } from "@/components/ayllo/Menu";
import { PageHeader, Section } from "@/components/ayllo/Page";
import { Photo } from "@/components/ayllo/Photo";
import { PhotoGallery } from "@/components/ayllo/PhotoGallery";
import { RequestCard } from "@/components/ayllo/RequestCard";
import { ItemCardSkeleton, MatchCardSkeleton, Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { StatusLine, statusProps } from "@/components/ayllo/StatusLine";
import { MeNav, SubNav } from "@/components/ayllo/SubNav";
import { TabPanel, Tabs } from "@/components/ayllo/Tabs";
import { useToast } from "@/components/ayllo/Toast";
import { VoiceOrb, type VoiceOrbState } from "@/components/ayllo/VoiceOrb";
import { categories, conditions, radiusChoices, radiusShortLabel } from "@/lib/client/categories";
import { exampleDemo, exampleItems, exampleRequests } from "@/lib/client/examples";
import { buildFixtures, fixtureSession } from "@/lib/client/fixtures";
import { STATUS_STEPS, statusForListing, statusForMatch, statusForNeed, statusForRequest } from "@/lib/client/status";
import type { TalkCaption } from "@/lib/client/talk/engine";
import type { Radius } from "@/lib/client/types";

import styles from "./Gallery.module.css";

const colorTokens = [
  "bg", "surface", "sunken", "ink", "muted", "border", "border-strong",
  "primary", "primary-hover", "primary-soft", "accent", "accent-soft",
  "success", "success-soft", "warning", "warning-soft", "danger", "danger-soft",
];

const typeTokens: { token: string; name: string; sample: string; display?: boolean }[] = [
  { token: "--text-display", name: "Display 64 (48 on a phone)", sample: "Ask once.", display: true },
  { token: "--text-32", name: "Heading 32", sample: "Your matches", display: true },
  { token: "--text-20", name: "Title 20", sample: "Calculus: Early Transcendentals, 8th edition", display: true },
  { token: "--text-16", name: "Body 16", sample: "Ayllo keeps checking new posts and brings fitting items to you." },
  { token: "--text-13", name: "Caption 13", sample: "From Amira · BMCC · 2 hours ago" },
];

const spaceTokens = ["half", "1", "2", "3", "4", "5", "6", "8", "10", "12"];

const orbStates: VoiceOrbState[] = ["idle", "listening", "thinking", "speaking", "error"];
const orbLabels: Record<VoiceOrbState, string> = {
  idle: "Start talking",
  listening: "Stop listening and send",
  thinking: "Please wait",
  speaking: "Skip and answer now",
  error: "Try the microphone again",
};
const orbHints: Record<VoiceOrbState, string> = {
  idle: "Tap the microphone to answer",
  listening: "Listening… tap when you’re done",
  thinking: "Ayllo is thinking…",
  speaking: "Ayllo is speaking · tap to skip",
  error: "I didn’t catch that. Tap the microphone to try again",
};

const captions: TalkCaption[] = [
  { id: 1, speaker: "ayllo", text: "Hi Maya. What do you need?" },
  { id: 2, speaker: "you", text: "I need the calculus textbook for MAT 301." },
  { id: 3, speaker: "ayllo", text: "Got it, a calculus textbook. Which edition does your class use?" },
  { id: 4, speaker: "you", text: "The eighth edition, Early Transcendentals." },
  { id: 5, speaker: "note", text: "Ayllo’s live help is resting, so it will ask its set questions." },
  { id: 6, speaker: "ayllo", text: "When could you pick it up?" },
  { id: 7, speaker: "you", text: "Weekdays after class", pending: true },
];

const refusalCaptions: TalkCaption[] = [
  { id: 1, speaker: "you", text: "I’m looking for cigarettes." },
  { id: 2, speaker: "ayllo", text: "Ayllo can’t help with weapons, drugs, medication, alcohol or tobacco. What else can I help you find?", refusal: true },
];

function Block({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} className={styles.block} aria-labelledby={id + "-title"}>
      <header className={styles.blockHead}>
        <h2 id={id + "-title"} className={styles.blockTitle}>
          {title}
        </h2>
        {note ? <p className="ayllo-muted">{note}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Sample({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? styles.sampleWide : styles.sample}>
      <p className={styles.sampleLabel}>{label}</p>
      {children}
    </div>
  );
}

export function Gallery() {
  const toast = useToast();
  const [fx] = useState(() => buildFixtures());
  const [tab, setTab] = useState<"items" | "asks">("items");
  const [radius, setRadius] = useState<Radius>(3);
  const [condition, setCondition] = useState<string>("Good");
  const [dialog, setDialog] = useState<null | "given" | "block" | "busy" | "sheet">(null);
  const [calls, setCalls] = useState(false);
  const [agree, setAgree] = useState(true);
  const [chips, setChips] = useState([
    { key: "type", label: "Type", value: "book" },
    { key: "course", label: "Course", value: "MAT 301" },
    { key: "edition", label: "Edition", value: "8th" },
  ]);

  const match = (id: string) => fx.matches.find((entry) => entry.id === id)!;
  const need = (id: string) => fx.mine.needs.find((entry) => entry.id === id)!;
  const mine = (id: string) => fx.mine.listings.find((entry) => entry.id === id)!;
  const sent = (id: string) => fx.mine.requests.find((entry) => entry.id === id)!;
  const textbook = fx.listings.find((entry) => entry.id === "lst-textbook")!;
  const chair = fx.listings.find((entry) => entry.id === "lst-chair")!;
  const pantry = fx.listings.find((entry) => entry.id === "lst-pantry")!;
  const calculator = fx.listings.find((entry) => entry.id === "lst-calculator")!;

  return (
    <div className={styles.gallery}>
      <PageHeader
        title="Component gallery"
        description="Every component of the Ayllo redesign, in every state, with realistic fixtures. Add ?fixtures=maya to the address to see the shell signed in."
        actions={
          <>
            <Button href="/dev/components?fixtures=maya" size="sm">
              Signed in
            </Button>
            <Button href="/dev/components?fixtures=guest" size="sm">
              Signed out
            </Button>
          </>
        }
      />

      <nav aria-label="Gallery sections" className={styles.toc}>
        {[
          ["tokens", "Tokens"], ["buttons", "Buttons"], ["forms", "Forms"], ["tabs", "Tabs"], ["chips", "Chips and badges"], ["cards", "Cards"],
          ["photos", "Photos"], ["items", "Item cards"], ["matches", "Match cards"], ["status", "Status line"], ["overlays", "Overlays"],
          ["empty", "Empty and loading"], ["voice", "Talk to Ayllo"], ["shell", "App shell"], ["icons", "Icons"],
        ].map(([id, label]) => (
          <a key={id} href={"#" + id} className={styles.tocLink}>
            {label}
          </a>
        ))}
      </nav>

      <Block id="tokens" title="Tokens" note="components/ayllo/tokens.css. Every color pair below passes WCAG AA.">
        <div className={styles.swatches}>
          {colorTokens.map((token) => (
            <div key={token} className={styles.swatch}>
              <span className={styles.swatchColor} style={{ background: "var(--color-" + token + ")" }} />
              <code>{token}</code>
            </div>
          ))}
        </div>
        <div className={styles.typeScale}>
          {typeTokens.map((entry) => (
            <div key={entry.token} className={styles.typeRow}>
              <span className={styles.sampleLabel}>{entry.name}</span>
              <span className={entry.display ? styles.typeDisplay : undefined} style={{ fontSize: "var(" + entry.token + ")" }}>
                {entry.sample}
              </span>
            </div>
          ))}
        </div>
        <div className={styles.spaces}>
          {spaceTokens.map((token) => (
            <div key={token} className={styles.space}>
              <span className={styles.spaceBar} style={{ width: "var(--space-" + token + ")" }} />
              <code>space-{token}</code>
            </div>
          ))}
        </div>
        <div className={styles.row}>
          <Sample label="Radius 12 px, border, the one shadow">
            <Card padding="md">A card</Card>
          </Sample>
          <Sample label="Focus ring (Tab to see it)">
            <Button>Focus me</Button>
          </Sample>
          <Sample label="Logo">
            <div className={styles.row}>
              <Logo href={null} />
              <Logo href={null} size="lg" />
            </div>
          </Sample>
        </div>
      </Block>

      <Block id="buttons" title="Button" note="One primary action per view. Labels are verbs in sentence case.">
        <div className={styles.row}>
          <Sample label="Primary">
            <div className={styles.row}>
              <Button variant="primary" size="lg">I’m interested</Button>
              <Button variant="primary">Give an item</Button>
              <Button variant="primary" size="sm">Plan pickup</Button>
            </div>
          </Sample>
          <Sample label="Secondary">
            <div className={styles.row}>
              <Button size="lg">Ask by typing</Button>
              <Button>Edit details</Button>
              <Button size="sm">Check again</Button>
            </div>
          </Sample>
          <Sample label="Quiet">
            <div className={styles.row}>
              <Button variant="quiet" size="lg">Not for me</Button>
              <Button variant="quiet">Withdraw</Button>
              <Button variant="quiet" size="sm">Clear filters</Button>
            </div>
          </Sample>
        </div>
        <div className={styles.row}>
          <Sample label="With icons">
            <div className={styles.row}>
              <Button variant="primary" iconStart="plus">Give an item</Button>
              <Button iconStart="mic">Talk to Ayllo</Button>
              <Button variant="quiet" iconEnd="arrow">See all matches</Button>
            </div>
          </Sample>
          <Sample label="Loading">
            <div className={styles.row}>
              <Button variant="primary" loading>Posting</Button>
              <Button loading>Saving</Button>
            </div>
          </Sample>
          <Sample label="Disabled">
            <div className={styles.row}>
              <Button variant="primary" disabled>Post my request</Button>
              <Button disabled>Save my area</Button>
              <Button variant="quiet" disabled>Withdraw</Button>
            </div>
          </Sample>
        </div>
        <div className={styles.row}>
          <Sample label="Danger">
            <div className={styles.row}>
              <Button variant="primary" tone="danger">Block Jordan</Button>
              <Button tone="danger">Remove my number</Button>
              <Button variant="quiet" tone="danger">Report</Button>
            </div>
          </Sample>
          <Sample label="As a link">
            <div className={styles.row}>
              <Button href="/board" variant="primary">Browse the board</Button>
              <Button href="/ask" variant="quiet">or type it</Button>
            </div>
          </Sample>
          <Sample label="Icon buttons">
            <div className={styles.row}>
              <IconButton icon="close" label="Close" />
              <IconButton icon="more" label="More actions" variant="secondary" />
              <IconButton icon="send" label="Send" size="sm" variant="secondary" />
            </div>
          </Sample>
        </div>
        <Sample label="Full width" wide>
          <Button variant="primary" size="lg" fullWidth iconStart="mic">
            Tell Ayllo what you need
          </Button>
        </Sample>
      </Block>

      <Block id="forms" title="Field, Input, Textarea, Select, Checkbox, Toggle, RadioPills">
        <div className={styles.formGrid}>
          <Field label="What are you giving?" hint="A few words. Add the course and the edition for a textbook." required>
            <Input placeholder="Calculus: Early Transcendentals, 8th edition" defaultValue="" />
          </Field>
          <Field label="Search the board" hideLabel>
            <Input type="search" iconStart="search" placeholder="Search items, like “calculator”" />
          </Field>
          <Field label="Neighborhood or campus" hint="We never store an address.">
            <Input iconStart="pin" defaultValue="City College" list="gallery-places" />
          </Field>
          <Field label="Pickup spot" error="Add a public pickup spot so your neighbor knows where to meet." required>
            <Input defaultValue="" />
          </Field>
          <Field label="First name" optional>
            <Input defaultValue="Maya" disabled />
          </Field>
          <Field label="Type your answer" hideLabel>
            <Input placeholder="Type your answer" end={<IconButton icon="send" label="Send" size="sm" />} />
          </Field>
          <Field label="Category">
            <Select defaultValue="books">
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sort" hideLabel>
            <Select iconStart="sort" defaultValue="new">
              <option value="new">Newest first</option>
              <option value="az">A to Z</option>
            </Select>
          </Field>
          <Field label="Details" optional aside="74 / 1500" hint="Condition, what is included, anything a neighbor should know.">
            <Textarea defaultValue="A little highlighting in chapters 2 and 3, no missing pages." />
          </Field>
          <Field label="Message to Amira" error="Leave out phone numbers and addresses. You will agree on a pickup plan once chosen.">
            <Textarea defaultValue="Call me at 212 555 0100" rows={3} />
          </Field>
        </div>
        <datalist id="gallery-places">
          {fixtureSession.places.map((place) => (
            <option key={place} value={place} />
          ))}
        </datalist>
        <div className={styles.formGrid}>
          <div className={styles.stack}>
            <Checkbox label="This is what I need. Post it." checked={agree} onChange={(event) => setAgree(event.target.checked)} />
            <Checkbox label="It is sealed, unopened and not past its date" description="Food must be sealed. No home-cooked or opened food." defaultChecked={false} />
            <Checkbox label="Text me a code to check this number" disabled />
          </div>
          <div className={styles.stack}>
            <Toggle label="Call me when Ayllo finds a match" description="Calls only if you opt in. You can pause them at any time." checked={calls} onChange={(event) => setCalls(event.target.checked)} />
            <Toggle label="Pause all calls" defaultChecked />
            <Toggle label="Call neighbors about items I give" disabled />
          </div>
          <RadioPills<Radius>
            legend="How far can you go to pick something up?"
            name="gallery-radius"
            options={radiusChoices.map((value) => ({ value, label: radiusShortLabel(value) }))}
            value={radius}
            onChange={setRadius}
            hint="Ayllo only shows matches inside this distance."
          />
          <RadioPills legend="Condition" name="gallery-condition" options={conditions.map((value) => ({ value: value as string, label: value }))} value={condition} onChange={setCondition} />
          <RadioPills legend="Disabled" name="gallery-disabled" options={[{ value: "a", label: "Like new" }, { value: "b", label: "Good" }]} value="a" onChange={() => {}} disabled />
        </div>
      </Block>

      <Block id="tabs" title="Tabs, SubNav, MeNav" note="Tabs switch panels inside a page. SubNav and MeNav link real pages.">
        <Sample label="Tabs with counts (arrow keys move)" wide>
          <Tabs label="Board" idBase="gallery-board" value={tab} onChange={setTab} tabs={[{ id: "items", label: "Items to pick up", count: exampleItems.length }, { id: "asks", label: "Neighbors asking", count: exampleRequests.length }]} />
          <TabPanel idBase="gallery-board" id="items" active={tab === "items"}>
            <p className="ayllo-muted">Panel: items to pick up.</p>
          </TabPanel>
          <TabPanel idBase="gallery-board" id="asks" active={tab === "asks"}>
            <p className="ayllo-muted">Panel: neighbors asking.</p>
          </TabPanel>
        </Sample>
        <Sample label="Tabs, fill" wide>
          <Tabs label="Sign in or create an account" idBase="gallery-login" value="in" onChange={() => {}} fill tabs={[{ id: "in", label: "Sign in" }, { id: "up", label: "Create account" }]} />
        </Sample>
        <Sample label="MeNav on /me, with counts" wide>
          <MeNav pathname="/me" waitingRequests={2} openNeeds={3} />
        </Sample>
        <Sample label="MeNav on /me/settings" wide>
          <MeNav pathname="/me/settings" />
        </Sample>
        <Sample label="SubNav, custom" wide>
          <SubNav label="Example" pathname="/matches" items={[{ href: "/matches", label: "Matches", count: 2, countLabel: "2 unread matches" }, { href: "/board", label: "Board" }]} />
        </Sample>
      </Block>

      <Block id="chips" title="Chip, Badge, CountBadge, Avatar">
        <div className={styles.row}>
          <Sample label="Static chips">
            <div className={styles.row}>
              <Chip value="calculus textbook" tone="primary" icon="check" />
              <Chip label="Edition" value="8th" />
              <Chip value="about 1 mi" icon="pin" />
              <Chip label="Suggested" value="hardcover" tone="accent" icon="sparkle" />
            </div>
          </Sample>
          <Sample label="Removable">
            <div className={styles.row}>
              <Chip value="City College" icon="pin" onRemove={() => toast.toast("Filter removed")} />
              <Chip label="Size" value="M" onRemove={() => toast.toast("Filter removed")} />
            </div>
          </Sample>
          <Sample label="Editable (press, type, Enter)">
            <div className={styles.row}>
              {chips.map((chip) => (
                <Chip
                  key={chip.key}
                  label={chip.label}
                  value={chip.value}
                  tone="accent"
                  onEdit={(value) => setChips((list) => (value ? list.map((entry) => (entry.key === chip.key ? { ...entry, value } : entry)) : list.filter((entry) => entry.key !== chip.key)))}
                  onRemove={() => setChips((list) => list.filter((entry) => entry.key !== chip.key))}
                />
              ))}
            </div>
          </Sample>
        </div>
        <div className={styles.row}>
          <Sample label="Badges">
            <div className={styles.row}>
              <Badge>Good</Badge>
              <Badge tone="primary">Textbooks &amp; books</Badge>
              <Badge tone="accent">New</Badge>
              <Badge tone="success" icon="check">Given</Badge>
              <Badge tone="warning">Chosen for another neighbor</Badge>
              <Badge tone="danger">Blocked</Badge>
              <Badge tone="example">Example</Badge>
            </div>
          </Sample>
          <Sample label="Count badges">
            <div className={styles.row}>
              <CountBadge count={1} label="unread match" />
              <CountBadge count={7} label="unread matches" />
              <CountBadge count={12} label="unread matches" />
            </div>
          </Sample>
          <Sample label="Avatars">
            <div className={styles.row}>
              <Avatar name="Maya" size="sm" />
              <Avatar name="Amira" />
              <Avatar name="Daniel" size="lg" />
              <Avatar name="Maya" tone="primary" />
              <Avatar name="Grace" tone="accent" />
            </div>
          </Sample>
        </div>
      </Block>

      <Block id="cards" title="Card, Notice">
        <div className={styles.grid3}>
          <Card>
            <h3 className="ayllo-title">Default card</h3>
            <p className="ayllo-muted">White surface, 12 px radius, 1 px border, one soft shadow.</p>
          </Card>
          <Card href="/board">
            <h3 className="ayllo-title">Link card</h3>
            <p className="ayllo-muted">The whole card is a link and lifts on hover.</p>
          </Card>
          <Card flat padding="md">
            <h3 className="ayllo-title">Flat card</h3>
            <p className="ayllo-muted">Quiet, on the page background.</p>
          </Card>
        </div>
        <div className={styles.grid2}>
          <Notice title="Showing interest does not reserve the item">Amira chooses one neighbor. You will see it here as soon as she does.</Notice>
          <Notice tone="success" title="Pickup planned" action={<Button size="sm">See the plan</Button>}>
            Saturday at 2 pm, at the library entrance at 199 Chambers Street.
          </Notice>
          <Notice tone="warning" title="This item can’t be requested on Ayllo">
            Ayllo can’t help with weapons, drugs, medication, alcohol or tobacco. Anything else a neighbor could give away is welcome.
          </Notice>
          <Notice tone="danger" title="We couldn’t post your item" action={<Button size="sm">Try again</Button>}>
            Check your connection. Your draft is saved on this device.
          </Notice>
        </div>
      </Block>

      <Block id="photos" title="Photo, PhotoGallery" note="Fixed ratios, so nothing jumps when images load.">
        <div className={styles.grid4}>
          <Sample label="4:5">
            <Photo src="/images/chair.jpg" alt="Grey reading chair" />
          </Sample>
          <Sample label="1:1">
            <Photo src="/demo/textbook.svg" alt="Calculus textbook" ratio="1/1" />
          </Sample>
          <Sample label="4:3">
            <Photo src="/images/sofa.jpg" alt="Green velvet sofa" ratio="4/3" />
          </Sample>
          <Sample label="No photo (fallback tile)">
            <Photo alt="No photo" fallbackIcon="books" />
          </Sample>
        </div>
        <div className={styles.grid2}>
          <Sample label="Gallery, three photos (arrow keys)">
            <PhotoGallery photos={chair.photos} title={chair.title} />
          </Sample>
          <Sample label="Gallery, one photo, with an overlay badge">
            <PhotoGallery photos={exampleItems[0].photos} title={exampleItems[0].title} overlay={<Badge tone="example">Example</Badge>} />
          </Sample>
        </div>
      </Block>

      <Block id="items" title="ItemCard" note="Giver first, 4:5 photo, no Free badge. Example badge only on demo items.">
        <div className={styles.itemGrid}>
          <ItemCard item={textbook} featured className={styles.featured} priority />
          <ItemCard item={pantry} />
          <ItemCard item={calculator} />
          <ItemCard item={chair} />
          <ItemCard item={{ ...fx.listings.find((entry) => entry.id === "lst-sofa")!, status: "reserved" }} />
          <ItemCard item={exampleItems[0]} />
          <ItemCard item={{ ...textbook, id: "lst-long", title: "Principles of Microeconomics, 9th edition, with the study guide and a pack of index cards", photos: [] }} />
          <ItemCardSkeleton />
        </div>
        <Sample label="Requests (Neighbors asking): no photo" wide>
          <div className={styles.grid3}>
            <ItemCard item={exampleRequests[0]} />
            <ItemCard item={exampleRequests[1]} />
            <ItemCard item={fx.listings.find((entry) => entry.id === "lst-ask-coat")!} />
          </div>
        </Sample>
      </Block>

      <Block id="matches" title="MatchCard" note="Photo, title, why it fits, distance, giver, and the status line.">
        <div className={styles.matchList}>
          <Sample label="New match" wide>
            <MatchCard match={match("match-textbook")} />
          </Sample>
          <Sample label="Read, already requested, selected in the split view" wide>
            <MatchCard match={match("match-2")} status={statusForMatch(match("match-2"), sent("req-sent-chair"))} selected />
          </Sample>
          <Sample label="With a call in progress and actions" wide>
            <MatchCard
              match={match("match-1")}
              callNote="Ayllo is calling you about the grey reading chair"
              actions={
                <>
                  <Button size="sm" variant="primary">I’m interested</Button>
                  <Button size="sm" variant="quiet">Not for me</Button>
                </>
              }
            />
          </Sample>
          <Sample label="Possible match, same neighborhood" wide>
            <MatchCard match={match("match-3")} />
          </Sample>
          <Sample label="Landing demo: slides in, exact distance" wide>
            <MatchCard match={exampleDemo.match} distance={exampleDemo.distance} animateIn />
          </Sample>
          <Sample label="Item no longer available" wide>
            <MatchCard match={{ ...match("match-3"), id: "match-gone", read: true, item: { ...match("match-3").item, status: "reserved" } }} />
          </Sample>
          <Sample label="Loading" wide>
            <SkeletonGroup label="Loading matches">
              <MatchCardSkeleton />
            </SkeletonGroup>
          </Sample>
        </div>
      </Block>

      <Block id="status" title="StatusLine" note="Asked, Matched, Requested, Chosen, Pickup planned, Given. The same line everywhere.">
        <div className={styles.grid2}>
          {STATUS_STEPS.map((step) => (
            <Sample key={step.id} label={"Full: " + step.label}>
              <StatusLine step={step.id} label={step.id === "requested" ? "Waiting for the giver to choose" : undefined} />
            </Sample>
          ))}
        </div>
        <div className={styles.grid3}>
          <Sample label="Compact: need with no match">
            <StatusLine variant="compact" {...statusProps(statusForNeed(need("need-calculator"), { matches: fx.matches }))} />
          </Sample>
          <Sample label="Compact: need with a match">
            <StatusLine variant="compact" {...statusProps(statusForNeed(need("need-textbook"), { matches: fx.matches }))} />
          </Sample>
          <Sample label="Compact: request sent">
            <StatusLine variant="compact" {...statusProps(statusForRequest(sent("req-sent-chair")))} />
          </Sample>
          <Sample label="Compact: pickup planned">
            <StatusLine variant="compact" {...statusProps(statusForRequest(sent("req-sent-desk")))} />
          </Sample>
          <Sample label="Compact: my item with requests">
            <StatusLine variant="compact" {...statusProps(statusForListing(mine("my-sofa"), fx.mine.incoming))} />
          </Sample>
          <Sample label="Compact: given">
            <StatusLine variant="compact" {...statusProps(statusForListing(mine("my-shirts")))} />
          </Sample>
          <Sample label="Stopped (expired)">
            <StatusLine variant="compact" {...statusProps(statusForRequest(sent("req-sent-lamp")))} />
          </Sample>
          <Sample label="Stopped, full">
            <StatusLine {...statusProps(statusForRequest(sent("req-sent-lamp")))} />
          </Sample>
          <Sample label="Not started (on the board)">
            <StatusLine variant="compact" {...statusProps(statusForListing(mine("my-sofa"), []))} />
          </Sample>
        </div>
      </Block>

      <Block id="overlays" title="Dialog, Sheet, Menu, Toast" note="Dialogs are for short confirmations only. Items and matches are pages.">
        <div className={styles.row}>
          <Sample label="Dialog">
            <div className={styles.row}>
              <Button onClick={() => setDialog("given")}>Confirm given</Button>
              <Button tone="danger" onClick={() => setDialog("block")}>Block</Button>
              <Button onClick={() => setDialog("busy")}>While saving</Button>
            </div>
          </Sample>
          <Sample label="Sheet">
            <Button onClick={() => setDialog("sheet")}>Open the Give or Ask sheet</Button>
          </Sample>
          <Sample label="Menu">
            <div className={styles.row}>
              <Menu
                label="More actions"
                align="start"
                items={[
                  { id: "report", label: "Report this item", icon: "flag", onSelect: () => toast.toast("Report dialog opens") },
                  { id: "block", label: "Block Amira", icon: "ban", tone: "danger", separated: true, onSelect: () => setDialog("block") },
                ]}
              />
              <Menu
                label="Account menu for Maya"
                align="start"
                trigger={<Avatar name="Maya" tone="primary" />}
                header={
                  <>
                    <strong>Maya</strong>
                    <span className="ayllo-caption">Harlem · within 3 mi</span>
                  </>
                }
                items={[
                  { id: "me", label: "My items", icon: "gift", href: "/me" },
                  { id: "settings", label: "Settings", icon: "user", href: "/me/settings" },
                  { id: "out", label: "Sign out", icon: "logout", separated: true, onSelect: () => toast.success("You’re signed out.") },
                ]}
              />
            </div>
          </Sample>
          <Sample label="Toast">
            <div className={styles.row}>
              <Button onClick={() => toast.success("Request posted. Ayllo is watching new posts for you.")}>Success</Button>
              <Button onClick={() => toast.error("Could not save your area. Try again.")}>Error</Button>
              <Button onClick={() => toast.toast("1 new match for your calculus textbook", { action: { label: "View", onAction: () => {} } })}>With action</Button>
            </div>
          </Sample>
        </div>
        <Dialog
          open={dialog === "given"}
          onClose={() => setDialog(null)}
          title="Did Wei pick it up?"
          description="This closes the item for everyone and tells the other neighbors kindly."
          actions={
            <>
              <Button variant="quiet" onClick={() => setDialog(null)}>Not yet</Button>
              <Button variant="primary" onClick={() => { setDialog(null); toast.success("Given. Thank you for giving."); }}>Confirm given</Button>
            </>
          }
        />
        <Dialog
          open={dialog === "block"}
          onClose={() => setDialog(null)}
          title="Block Amira?"
          description="You won’t see each other’s posts or requests. You can unblock in Settings."
          actions={
            <>
              <Button variant="quiet" onClick={() => setDialog(null)}>Cancel</Button>
              <Button variant="primary" tone="danger" onClick={() => setDialog(null)}>Block Amira</Button>
            </>
          }
        />
        <Dialog
          open={dialog === "busy"}
          onClose={() => setDialog(null)}
          dismissible={false}
          title="Release this item?"
          description="Wei is told and the item goes back on the board."
          actions={
            <>
              <Button variant="quiet" disabled>Cancel</Button>
              <Button variant="primary" loading>Releasing</Button>
              <Button variant="quiet" size="sm" onClick={() => setDialog(null)}>Close demo</Button>
            </>
          }
        />
        <Sheet open={dialog === "sheet"} onClose={() => setDialog(null)} title="What would you like to do?" description="A sheet rises from the bottom on a phone and sits centered on larger screens.">
          <div className={styles.stack}>
            <Button variant="primary" size="lg" fullWidth iconStart="mic" onClick={() => setDialog(null)}>Ask out loud</Button>
            <Button size="lg" fullWidth iconStart="gift" onClick={() => setDialog(null)}>Give an item</Button>
          </div>
        </Sheet>
      </Block>

      <Block id="empty" title="EmptyState, Skeleton" note="An empty state is never a blank box. Skeletons have the size of what is loading.">
        <div className={styles.grid2}>
          <Card>
            <EmptyState
              icon="bell"
              title="Nothing matches yet"
              description="Ayllo is watching new posts for you."
              actions={<Button variant="primary" iconStart="mic">Ask for something else</Button>}
            >
              <div className={styles.stack}>
                <StatusLine variant="compact" {...statusProps(statusForNeed(need("need-calculator")))} />
                <p className="ayllo-caption">Graphing calculator · asked 2 days ago</p>
              </div>
            </EmptyState>
          </Card>
          <Card>
            <EmptyState tone="error" title="We couldn’t load your matches" description="Check your connection and try again." actions={<Button iconStart="refresh">Try again</Button>} />
          </Card>
          <Card>
            <EmptyState icon="search" title="Can’t find it?" description="Ask once and Ayllo will watch for it." actions={<><Button variant="primary">Ask for it</Button><Button variant="quiet">Clear filters</Button></>} />
          </Card>
          <Card>
            <EmptyState compact icon="ban" title="You haven’t blocked anyone" description="Blocked neighbors appear here." headingLevel={3} />
          </Card>
        </div>
        <SkeletonGroup label="Loading examples" className={styles.grid3}>
          <div className={styles.stack}>
            <Skeleton width="60%" />
            <Skeleton />
            <Skeleton width="80%" />
          </div>
          <div className={styles.row}>
            <Skeleton variant="circle" width="var(--space-6)" height="var(--space-6)" />
            <div className={styles.grow}>
              <Skeleton width="50%" />
              <Skeleton width="30%" />
            </div>
          </div>
          <Skeleton variant="block" ratio="16 / 9" />
        </SkeletonGroup>
      </Block>

      <Block id="voice" title="VoiceOrb, CaptionFeed, RequestCard" note="The orb is the only place where gradients are allowed. Its state is always written as text too.">
        <div className={styles.orbs}>
          {orbStates.map((state) => (
            <div key={state} className={styles.orbCell}>
              <VoiceOrb state={state} label={orbLabels[state]} hint={orbHints[state]} onPress={() => toast.toast("Orb pressed: " + state)} />
            </div>
          ))}
        </div>
        <div className={styles.row}>
          <Sample label="Medium (landing hero)">
            <div className={styles.row}>
              {orbStates.map((state) => (
                <VoiceOrb key={state} state={state} size="md" label={orbLabels[state]} hideText />
              ))}
            </div>
          </Sample>
          <Sample label="Small (inline, simulated call)">
            <div className={styles.row}>
              {orbStates.map((state) => (
                <VoiceOrb key={state} state={state} size="sm" label={orbLabels[state]} hideText />
              ))}
            </div>
          </Sample>
          <Sample label="Disabled">
            <VoiceOrb state="idle" size="md" label="Start talking" hideText disabled />
          </Sample>
        </div>
        <div className={styles.talk}>
          <div className={styles.stack}>
            <Sample label="CaptionFeed: both speakers, a note, a pending line" wide>
              <Card padding="md">
                <CaptionFeed captions={captions} userName="Maya" />
              </Card>
            </Sample>
            <Sample label="CaptionFeed: a kind refusal" wide>
              <Card padding="md">
                <CaptionFeed captions={refusalCaptions} />
              </Card>
            </Sample>
            <Sample label="CaptionFeed: before the first line" wide>
              <Card padding="md">
                <CaptionFeed captions={[]} />
              </Card>
            </Sample>
          </div>
          <div className={styles.stack}>
            <Sample label="RequestCard: live, filling in" wide>
              <RequestCard live fields={{ item: "calculus textbook", details: "Early Transcendentals, 8th edition, for MAT 301", area: "Harlem", pickup: "", name: "" }} radiusNote="within 3 mi" />
            </Sample>
            <Sample label="RequestCard: live, nothing yet" wide>
              <RequestCard live fields={{}} />
            </Sample>
            <Sample label="RequestCard: complete, with actions" wide>
              <RequestCard
                fields={{ item: "graphing calculator", details: "TI-84 or similar, for precalculus", area: "BMCC", pickup: "Weekdays after class, on campus", name: "Maya" }}
                radiusNote="within 3 mi"
                footer={
                  <>
                    <Button variant="primary">Post my request</Button>
                    <Button variant="quiet">Keep talking</Button>
                  </>
                }
              />
            </Sample>
          </div>
        </div>
      </Block>

      <Block id="shell" title="AppShell" note="Shown inside frames. Narrow the window under 768 px to see the tab bar and the phone top bar. The page around this gallery is the real, connected shell.">
        <Sample label="Signed in, 2 unread matches, on /matches" wide>
          <div className={styles.frame}>
            <AppShellView contained user={fixtureSession.user} unread={2} pathname="/matches" onSignOut={() => toast.success("You’re signed out.")}>
              <Section title="Page content goes here">
                <p className="ayllo-muted">The container is 1200 px wide at most, with gutters and safe-area insets.</p>
              </Section>
            </AppShellView>
          </div>
        </Sample>
        <Sample label="Signed out, on /board" wide>
          <div className={styles.frame}>
            <AppShellView contained user={null} unread={0} pathname="/board" onSignOut={() => {}}>
              <Section title="Board">
                <p className="ayllo-muted">Signed-out visitors see the logo, Board and Sign in.</p>
              </Section>
            </AppShellView>
          </div>
        </Sample>
        <Sample label="Session loading" wide>
          <div className={styles.frame}>
            <AppShellView contained user={undefined} unread={0} pathname="/board" onSignOut={() => {}}>
              <Skeleton width="40%" />
            </AppShellView>
          </div>
        </Sample>
        <Sample label="Focus route (/ask/talk): no tab bar, no footer" wide>
          <div className={styles.frame}>
            <AppShellView contained user={fixtureSession.user} unread={0} pathname="/ask/talk" onSignOut={() => {}}>
              <p className="ayllo-muted">Talk to Ayllo takes the whole screen.</p>
            </AppShellView>
          </div>
        </Sample>
      </Block>

      <Block id="icons" title="Icon" note="Line icons, 16, 20 and 24 px. Decorative unless a label is set.">
        <ul className={styles.icons}>
          {iconNames.map((name) => (
            <li key={name} className={styles.iconCell}>
              <Icon name={name} size="lg" />
              <code>{name}</code>
            </li>
          ))}
        </ul>
      </Block>
    </div>
  );
}
