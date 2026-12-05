"use client";
/* /me/needs: what I asked for, and the interest requests I sent to givers. */
import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Section } from "@/components/ayllo/Page";
import { useMatches, useMine } from "@/lib/client/hooks";
import type { Need, RequestView } from "@/lib/client/types";

import { ListSkeleton, LoadError, MeFrame } from "./MeFrame";
import shared from "./me.module.css";
import { NeedCard } from "./NeedCard";
import { SentRequest } from "./SentRequest";
import { isActiveNeed } from "./shared";

const requestOrder: Record<RequestView["state"], number> = {
  accepted: 0,
  pending: 1,
  completed: 2,
  covered: 3,
  need_closed: 3,
  blocked: 3,
  expired: 3,
  withdrawn: 3,
  unavailable: 3,
};

export function MyNeeds() {
  const { data, loading, error, refresh } = useMine();
  const { matches } = useMatches();
  const needs: Need[] = [...(data?.needs ?? [])].sort((a, b) => Number(isActiveNeed(b)) - Number(isActiveNeed(a)));
  const requests: RequestView[] = [...(data?.requests ?? [])].sort((a, b) => requestOrder[a.state] - requestOrder[b.state]);
  const empty = !!data && needs.length === 0 && requests.length === 0;

  return (
    <MeFrame
      actions={
        empty ? undefined : (
          <Button variant="primary" href={routes.ask} iconStart="search">
            Request an item
          </Button>
        )
      }
    >
      {loading && !data ? (
        <ListSkeleton />
      ) : error && !data ? (
        <LoadError error={error} onRetry={() => void refresh()} next={routes.needs} />
      ) : empty ? (
        <EmptyState
          icon="search"
          title="You haven't asked for anything yet"
          description="Ask once. Ayllo checks every new post for you. A textbook for your class, a winter coat, a pantry box: just say it."
          actions={
            <>
              <Button variant="primary" href={routes.talk} iconStart="mic">
                Tell Ayllo what you need
              </Button>
              <Button variant="quiet" href={routes.ask}>
                or type it
              </Button>
            </>
          }
        />
      ) : (
        <div className={shared.stack}>
          <Section title="Needs I posted" description="These describe what you need. Matches are suggestions; posting a need does not reserve an item.">
            {needs.length ? (
              <ul className={shared.list}>
                {needs.map((need) => (
                  <li key={need.id}>
                    <NeedCard need={need} matches={matches} requests={data?.requests ?? []} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                compact
                icon="search"
                headingLevel={3}
                title="Nothing you're looking for right now"
                description="Ask once and Ayllo watches new posts for you."
                actions={
                  <Button variant="secondary" href={routes.talk} iconStart="mic">
                    Tell Ayllo what you need
                  </Button>
                }
              />
            )}
          </Section>

          <Section title={<span id="sent-requests">Requests sent to givers</span>} description="These ask for a specific item. Wait for the giver to accept, then check the private pickup plan here.">
            {requests.length ? (
              <ul className={shared.list}>
                {requests.map((request) => (
                  <li key={request.id}>
                    <SentRequest request={request} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                compact
                icon="send"
                headingLevel={3}
                title="No requests sent yet"
                description="When an item fits, choose Ask the giver for this item. Track the giver's answer and pickup plan here."
                actions={
                  <Button variant="secondary" href={routes.matches}>
                    See my matches
                  </Button>
                }
              />
            )}
          </Section>
        </div>
      )}
    </MeFrame>
  );
}
