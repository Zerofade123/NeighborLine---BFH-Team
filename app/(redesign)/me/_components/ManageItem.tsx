"use client";
/*
  /me/items/[id]: manage one item I give.
  available → choose one neighbor among the requests waiting.
  reserved  → the chosen neighbor, the private pickup plan, release or confirm given.
  given     → done, with the small success moment right after confirming.
*/
import { useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Avatar } from "@/components/ayllo/Avatar";
import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { Toggle } from "@/components/ayllo/Choice";
import { Dialog } from "@/components/ayllo/Dialog";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Icon } from "@/components/ayllo/Icon";
import { Field } from "@/components/ayllo/Field";
import { Textarea } from "@/components/ayllo/Input";
import { PageHeader, Section } from "@/components/ayllo/Page";
import { Photo } from "@/components/ayllo/Photo";
import { SignInGate } from "@/components/ayllo/SignInGate";
import { NextStep } from "@/components/ayllo/NextStep";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { StatusLine, statusProps } from "@/components/ayllo/StatusLine";
import { useToast } from "@/components/ayllo/Toast";
import { categoryIcon, categoryLabel, limits } from "@/lib/client/categories";
import { firstName, needItem, relativeTime, timeLeft } from "@/lib/client/format";
import { refreshAfterChange, useMine, usePhoneProfile } from "@/lib/client/hooks";
import { chooseNeighbor, confirmGiven, releaseListing, savePickupPlan, setListingCalls } from "@/lib/client/listings";
import { statusForListing } from "@/lib/client/status";
import type { Listing, RequestView } from "@/lib/client/types";
import { canUseCalls } from "@/lib/client/voice";

import { ListSkeleton, LoadError } from "./MeFrame";
import styles from "./ManageItem.module.css";
import { SuccessMoment } from "./SuccessMoment";
import { errorText, isBlankPlan, meItemHref, PICKUP_TEMPLATE, waitingRequests } from "./shared";

const back = { href: routes.me, label: "My items" };

export function ManageItem({ id }: { id: string }) {
  return (
    <SignInGate title="Sign in to manage your item" fallback={<ManageSkeleton />} next={meItemHref(id)}>
      <ManageItemBody id={id} />
    </SignInGate>
  );
}

function ManageSkeleton() {
  return (
    <SkeletonGroup label="Loading your item">
      <div className={styles.skeletonHeader}>
        <Skeleton width="10ch" />
        <Skeleton width="24ch" height="var(--space-5)" />
      </div>
      <ListSkeleton rows={2} />
    </SkeletonGroup>
  );
}

function ManageItemBody({ id }: { id: string }) {
  const { data, loading, error, refresh } = useMine();
  const [justGiven, setJustGiven] = useState(false);
  const listing = data?.listings.find((entry) => entry.id === id);

  if (loading && !data) return <ManageSkeleton />;
  if (error && !data) {
    return (
      <>
        <PageHeader title="Manage my item" back={back} />
        <LoadError error={error} onRetry={() => void refresh()} next={meItemHref(id)} />
      </>
    );
  }
  if (!listing || listing.kind === "request") {
    return (
      <>
        <PageHeader title="Manage my item" back={back} />
        <EmptyState
          icon="box"
          title="This item is no longer here"
          description="It may have been removed. Everything you give is listed in My items."
          actions={
            <Button variant="primary" href={routes.me}>
              Back to Giving
            </Button>
          }
        />
      </>
    );
  }

  const incoming = (data?.incoming ?? []).filter((request) => request.listingId === listing.id);
  return <ManageListing listing={listing} incoming={incoming} justGiven={justGiven} onGiven={() => setJustGiven(true)} />;
}

function ManageListing({ listing, incoming, justGiven, onGiven }: { listing: Listing; incoming: RequestView[]; justGiven: boolean; onGiven: () => void }) {
  const status = statusForListing(listing, incoming);
  const chosen = incoming.find((request) => request.state === "accepted" || request.state === "completed");
  const chosenName = chosen ? firstName(chosen.name) : "your neighbor";
  const facts = [categoryLabel(listing.category), listing.condition !== "Not applicable" ? listing.condition : "", listing.area].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader title={listing.title} description={facts} back={back} />
      <div className={styles.layout}>
        <aside className={styles.aside} aria-label="About this item">
          <Card padding="none" className={styles.summary}>
            <Photo src={listing.photos[0]} alt={listing.title} ratio="1/1" priority fallbackIcon={categoryIcon(listing.category)} className={styles.photo} sizes="(min-width: 1024px) 360px, 96px" />
            <dl className={styles.facts}>
              <div>
                <dt>Pickup preference</dt>
                <dd>{listing.pickup || "Public place, to be agreed privately"}</dd>
              </div>
              <div>
                <dt>Posted</dt>
                <dd>{relativeTime(listing.createdAt)}</dd>
              </div>
            </dl>
          </Card>
          {listing.status === "available" ? (
            <Button href={routes.item(listing.id)} variant="quiet" iconEnd="chevronRight" size="sm">
              See it on the board
            </Button>
          ) : null}
        </aside>

        <div className={styles.main}>
          <Card padding="lg">
            <h2 className={styles.cardTitle}>Status</h2>
            <StatusLine variant="full" {...statusProps(status)} />
            <NextStep status={status} role="giver" />
          </Card>

          {listing.status === "available" ? <RequestsWaiting listing={listing} incoming={incoming} /> : null}
          {listing.status === "reserved" ? <Reserved listing={listing} chosen={chosen} chosenName={chosenName} onGiven={onGiven} /> : null}
          {listing.status === "given" ? (
            <Card padding="lg" className={styles.finish}>
              {justGiven ? (
                <SuccessMoment>
                  <p className={styles.successTitle}>Given. Thank you for giving.</p>
                  <p className={styles.muted}>{chosen ? chosenName + " has it now. " : ""}The item left the board for everyone.</p>
                </SuccessMoment>
              ) : (
                <Notice tone="success" title={chosen ? "Given to " + chosenName : "Given"}>
                  This item left the board. Thank you for giving.
                </Notice>
              )}
              <div className={styles.actions}>
                <Button variant="primary" href={routes.give} iconStart="plus">
                  Give another item
                </Button>
              </div>
            </Card>
          ) : null}

          {listing.status !== "given" ? <CallsToggle listing={listing} /> : null}
        </div>
      </div>
    </>
  );
}

function RequestsWaiting({ listing, incoming }: { listing: Listing; incoming: RequestView[] }) {
  const toast = useToast();
  const [choosing, setChoosing] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const waiting = waitingRequests(incoming, listing.id).sort((a, b) => a.expiresAt - b.expiresAt);

  if (!waiting.length) {
    return (
      <EmptyState
        compact
        icon="clock"
        headingLevel={2}
        title="No one has asked yet"
        description="Ayllo shows your item to neighbors who need it. When someone asks, you choose here."
      />
    );
  }

  async function choose(request: RequestView) {
    setChoosing(request.id);
    setFailure(null);
    try {
      await chooseNeighbor(listing.id, request.id);
      await refreshAfterChange();
      toast.success("You chose " + firstName(request.name) + ". Add a pickup plan.");
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setChoosing(null);
    }
  }

  return (
    <Section title="Requests waiting" description="Choose one neighbor. The others are told kindly once the item is given.">
      {failure ? (
        <Notice tone="danger" role="alert">
          {failure}
        </Notice>
      ) : null}
      <ul className={styles.requests}>
        {waiting.map((request) => {
          const name = firstName(request.name);
          const need = request.needTitle ? needItem(request.needTitle) : "";
          return (
            <li key={request.id}>
              <Card as="article" padding="lg" className={styles.request}>
                <div className={styles.person}>
                  <Avatar name={name} size="lg" />
                  <div className={styles.personText}>
                    <h3 className={styles.personName}>{name}</h3>
                    {need ? <p className={styles.muted}>Needs: {need}</p> : null}
                  </div>
                </div>
                {request.message ? <blockquote className={styles.message}>{request.message}</blockquote> : null}
                <div className={styles.requestFoot}>
                  <p className={styles.expires}>
                    <Icon name="clock" size="sm" />
                    {timeLeft(request.expiresAt) === "expired" ? "This request has expired" : "Answer " + timeLeft(request.expiresAt)}
                  </p>
                  <Button variant="primary" loading={choosing === request.id} disabled={!!choosing && choosing !== request.id} onClick={() => void choose(request)}>
                    {"Choose " + name}
                  </Button>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Reserved({ listing, chosen, chosenName, onGiven }: { listing: Listing; chosen: RequestView | undefined; chosenName: string; onGiven: () => void }) {
  const toast = useToast();
  const [plan, setPlan] = useState(() => listing.handoff || PICKUP_TEMPLATE);
  const [saving, setSaving] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"release" | "given" | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const hasPlan = !!listing.handoff;
  const need = chosen?.needTitle ? needItem(chosen.needTitle) : "";

  async function save() {
    if (isBlankPlan(plan)) {
      setPlanError("Add the day, the time and the public spot first.");
      return;
    }
    setSaving(true);
    setPlanError(null);
    try {
      await savePickupPlan(listing.id, plan);
      await refreshAfterChange();
      toast.success("Pickup plan saved. Only you and " + chosenName + " see it.");
    } catch (error) {
      setPlanError(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setDialogError(null);
    try {
      if (dialog === "release") {
        await releaseListing(listing.id);
        await refreshAfterChange();
        setDialog(null);
        toast.success("Released. Your item is back on the board.");
      } else {
        await confirmGiven(listing.id);
        onGiven();
        await refreshAfterChange();
        setDialog(null);
        toast.success("Given. Thank you for giving.");
      }
    } catch (error) {
      setDialogError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (busy) return;
    setDialog(null);
    setDialogError(null);
  }

  return (
    <>
      <Section title={chosen ? "You chose" : "Reserved for"}>
        <Card as="article" padding="lg" className={styles.request}>
          <div className={styles.person}>
            <Avatar name={chosenName} size="lg" tone="primary" />
            <div className={styles.personText}>
              <h3 className={styles.personName}>{chosenName}</h3>
              {need ? <p className={styles.muted}>Needs: {need}</p> : null}
            </div>
          </div>
          {chosen?.message ? <blockquote className={styles.message}>{chosen.message}</blockquote> : null}
        </Card>
      </Section>

      <Section title="Pickup plan" description={hasPlan ? "Saved. You can change it until the item is given." : "Agree on a day, a time and a public spot. Write it here so you both see the same plan."}>
        <Card padding="lg" className={styles.planCard}>
          <form
            className={styles.planForm}
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Field
              label={"Pickup plan with " + chosenName}
              hint={"Only you and " + chosenName + " see this. Meet in a public place. Never share an address."}
              error={planError}
              aside={plan.length + " / " + limits.handoff}
            >
              <Textarea rows={6} value={plan} maxLength={limits.handoff} onChange={(event) => setPlan(event.target.value)} />
            </Field>
            <div className={styles.actions}>
              <Button type="submit" variant={hasPlan ? "secondary" : "primary"} loading={saving}>
                Save pickup plan
              </Button>
            </div>
          </form>
        </Card>
      </Section>

      <Card padding="lg" className={styles.finish}>
        <div className={styles.finishText}>
          <h2 className={styles.cardTitle}>Finish the handoff</h2>
          <p className={styles.muted}>Once {chosenName} has the item, confirm it. If plans fall through, release it and choose again.</p>
        </div>
        <div className={styles.actions}>
          <Button variant={hasPlan ? "primary" : "secondary"} iconStart="check" onClick={() => setDialog("given")}>
            Confirm given
          </Button>
          <Button variant="quiet" onClick={() => setDialog("release")}>
            Release
          </Button>
        </div>
      </Card>

      <Dialog
        open={dialog === "release"}
        onClose={close}
        dismissible={!busy}
        title="Release this item?"
        description={chosenName[0].toUpperCase() + chosenName.slice(1) + " is told and it goes back on the board."}
        actions={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Keep it reserved
            </Button>
            <Button variant="primary" loading={busy} onClick={() => void confirm()}>
              Release
            </Button>
          </>
        }
      >
        {dialogError ? (
          <Notice tone="danger" role="alert">
            {dialogError}
          </Notice>
        ) : null}
      </Dialog>

      <Dialog
        open={dialog === "given"}
        onClose={close}
        dismissible={!busy}
        title={"Did " + chosenName + " pick it up?"}
        description="This closes the item for everyone."
        actions={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Not yet
            </Button>
            <Button variant="primary" loading={busy} iconStart="check" onClick={() => void confirm()}>
              Confirm given
            </Button>
          </>
        }
      >
        {dialogError ? (
          <Notice tone="danger" role="alert">
            {dialogError}
          </Notice>
        ) : null}
      </Dialog>
    </>
  );
}

function CallsToggle({ listing }: { listing: Listing }) {
  const { data: phone } = usePhoneProfile();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  if (!canUseCalls(phone, "giver")) return null;

  async function change(enabled: boolean) {
    setSaving(true);
    setFailure(null);
    try {
      await setListingCalls(listing.id, enabled);
      await refreshAfterChange();
      toast.success(enabled ? "Calls on for this item." : "Calls off for this item.");
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padding="lg">
      <Toggle
        label="Ayllo may call matching neighbors about this item"
        description="Phone optional. Calls only if you opt in."
        checked={!!listing.callOptIn}
        disabled={saving}
        onChange={(event) => void change(event.target.checked)}
      />
      {failure ? (
        <Notice tone="danger" role="alert" className={styles.toggleError}>
          {failure}
        </Notice>
      ) : null}
    </Card>
  );
}
