"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button, IconButton } from "@/components/ayllo/Button";
import { CaptionFeed } from "@/components/ayllo/CaptionFeed";
import { Notice } from "@/components/ayllo/Card";
import { Field } from "@/components/ayllo/Field";
import { Icon } from "@/components/ayllo/Icon";
import { Input } from "@/components/ayllo/Input";
import { RequestCard } from "@/components/ayllo/RequestCard";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { VoiceOrb } from "@/components/ayllo/VoiceOrb";
import { cx } from "@/components/ayllo/cx";
import { allowedInsteadCopy, limits } from "@/lib/client/categories";
import { useSession } from "@/lib/client/hooks";
import { loginHref } from "@/lib/client/session";
import type { RequestDraft } from "@/lib/client/talk/draft";
import { useTalk } from "@/lib/client/talk/useTalk";

import { PlaceInput } from "../../_components/PlaceInput";
import { RequestSummary } from "../../_components/RequestSummary";
import { fieldsFromDraft, type RequestFields } from "../../_components/requestFields";
import styles from "./TalkScreen.module.css";

/**
 * Talk to Ayllo. The engine (useTalk) owns the conversation; this screen only draws it:
 * the orb, the captions, the always-visible text input, and the request card filling in live.
 * It ends on the editable summary. Nothing is posted without the checkbox and the button.
 */
export function TalkScreen() {
  const talk = useTalk();
  const { user, naturalVoiceAvailable } = useSession();
  const [area, setArea] = useState("");
  const [areaError, setAreaError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [edits, setEdits] = useState<{ draft: RequestDraft; fields: RequestFields } | null>(null);
  const orbRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const autoStarted = useRef(false);

  const { loading, started, finished, voiceSupported, micBlocked, needsArea, start } = talk;
  const typingOnly = !voiceSupported;
  const thinking = talk.phase === "thinking";

  // No speech recognition (Firefox): open straight in typing mode, one question at a time.
  useEffect(() => {
    if (loading || started || voiceSupported || needsArea || autoStarted.current) return;
    autoStarted.current = true;
    start();
  }, [loading, started, voiceSupported, needsArea, start]);

  // When the microphone can't be used, the text input is the way to answer.
  useEffect(() => {
    if (started && !finished && micBlocked) inputRef.current?.focus();
  }, [started, finished, micBlocked]);

  function begin(options?: { area?: string; name?: string }) {
    setEdits(null);
    start(options);
    if (voiceSupported) window.requestAnimationFrame(() => orbRef.current?.focus());
  }

  function submitArea(event?: FormEvent) {
    event?.preventDefault();
    const value = area.trim();
    if (!value) {
      setAreaError("Add your campus or neighborhood, not your address.");
      return;
    }
    if (value.length > limits.area) {
      setAreaError("Keep it under " + limits.area + " characters.");
      return;
    }
    setAreaError(null);
    begin({ area: value });
  }

  function send(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value || thinking) return;
    // Typing before the first tap starts the conversation with this answer.
    if (!started) start({ microphone: false });
    talk.sendText(value);
    setText("");
  }

  if (loading) {
    return (
      <div className={styles.screen}>
        <BackLink />
        <Header />
        <div className={styles.loading}>
          <SkeletonGroup label="Getting Ayllo ready">
            <Skeleton variant="circle" width="calc(var(--space-10) * 2)" height="calc(var(--space-10) * 2)" />
            <Skeleton variant="text" width="40%" />
            <Skeleton variant="block" height="var(--control-md)" />
          </SkeletonGroup>
        </div>
      </div>
    );
  }

  if (finished && talk.draft) {
    const draft = talk.draft;
    const fields = edits && edits.draft === draft ? edits.fields : fieldsFromDraft(draft);
    return (
      <div className={cx(styles.screen, styles.done)}>
        <RequestSummary
          fields={fields}
          onChange={(next) => setEdits({ draft, fields: next })}
          entryMode="guided"
          autoFocus
          note={talk.draftError ? "You ended before Ayllo had everything. " + talk.draftError + " You can add it below." : null}
          secondary={
            <Button variant="quiet" size="lg" iconStart="mic" onClick={() => talk.mode === "ai" ? talk.resume(fields) : begin({ area: fields.area || undefined, name: fields.name || undefined })}>
              {talk.mode === "ai" ? "Keep talking" : "Start a new guided request"}
            </Button>
          }
        />
        {talk.captions.length ? (
          <details className={styles.transcript}>
            <summary>See the conversation</summary>
            <CaptionFeed captions={talk.captions} userName={fields.name || user?.name} className={styles.transcriptFeed} />
          </details>
        ) : null}
        <p className={styles.footnote}>
          <Link href={routes.ask} className="ayllo-link">
            Type it instead
          </Link>
        </p>
      </div>
    );
  }

  // The orb shows the error state while the microphone is blocked, as long as voice exists at all.
  const orbState = started && micBlocked && voiceSupported && talk.phase === "idle" ? "error" : talk.micPaused ? "idle" : talk.phase;
  const canInterrupt = voiceSupported && !micBlocked;

  return (
    <div className={styles.screen}>
      <BackLink />

      <div className={cx(styles.layout, started && styles.live)}>
        <section className={styles.stage} aria-label="Conversation with Ayllo">
          <Header />
          <VoiceOrb
            ref={orbRef}
            state={orbState}
            stateLabel={started && !voiceSupported ? "Typing mode" : started && talk.micPaused && !micBlocked ? "Microphone off" : undefined}
            paused={started && talk.micPaused && !micBlocked}
            aria-pressed={started ? !talk.micPaused && !micBlocked : undefined}
            size={started && micBlocked ? "md" : "lg"}
            label={!started && needsArea ? "Start talking" : talk.orbLabel}
            hint={talk.error ?? (!started && needsArea ? "First, where should Ayllo look?" : talk.status)}
            onPress={started ? talk.interrupt : needsArea ? () => submitArea() : () => begin()}
            disabled={started && micBlocked}
            className={styles.orb}
          />

          {!started ? (
            needsArea ? (
              <form className={styles.areaStep} onSubmit={submitArea} noValidate>
                <Field label="Which neighborhood are you in?" hint="Your CUNY campus or neighborhood. Never an address." error={areaError}>
                  <PlaceInput value={area} maxLength={limits.area} placeholder="BMCC or Harlem" onChange={(event) => setArea(event.target.value)} />
                </Field>
                <Button type="submit" variant="primary" size="lg" iconStart="mic" fullWidth>
                  Start talking
                </Button>
              </form>
            ) : (
              <div className={styles.startRow}>
                <Button variant="primary" size="lg" iconStart="mic" onClick={() => begin()}>
                  Start talking
                </Button>
                <p className={styles.small}>{naturalVoiceAvailable ? "Ayllo’s voice is AI-generated. Its reply text is sent to OpenAI for speech, with browser voice as a fallback. Your browser turns your answers into text; Ayllo does not store your audio." : "Your browser turns your voice into text and reads the replies aloud. Ayllo does not store your audio."}</p>
              </div>
            )
          ) : null}

          {typingOnly ? (
            <p className={styles.typingLine} role="status">
              <Icon name="keyboard" size="sm" />
              <span>Your browser can’t listen, so type your answers. Ayllo will still ask one question at a time.</span>
            </p>
          ) : started && micBlocked ? (
            <Notice tone="warning" className={styles.notice}>
              {talk.error || "Voice input is unavailable right now. You can keep typing your answers."}
            </Notice>
          ) : null}

          {talk.aiNeedsSignIn && !started ? (
            <Notice
              tone="info"
              className={styles.notice}
              title="Want a natural conversation? Sign in"
              action={
                <Button size="sm" variant="secondary" href={loginHref(routes.talk)}>
                  Sign in
                </Button>
              }
            >
              You’re in guided mode while signed out: it uses fixed questions, not live AI. Sign in to ask follow-up questions and change direction naturally.
            </Notice>
          ) : null}

          {started ? <p className={styles.small} role="status">{talk.mode === "ai" ? talk.aiError ? "Live AI paused" : "Live AI conversation" : "Guided mode · fixed questions, no live AI"}</p> : null}
          {started ? <CaptionFeed captions={talk.captions} userName={talk.fields.name || user?.name} className={styles.feed} placeholder="Ayllo’s first question appears here." /> : null}

          {talk.mode === "ai" && talk.draft ? (
            <Notice tone="info" title="Your draft is ready to check" className={styles.notice}>
              <p>Keep talking to make changes, or review the full request. Nothing is published yet.</p>
              <Button size="sm" variant="primary" onClick={talk.end}>Review my request</Button>
            </Notice>
          ) : null}

          {talk.aiError ? (
            <Notice tone="warning" title="Ayllo couldn’t continue" className={styles.notice}>
              <p>{talk.aiError}</p>
              <p>Your last answer is still above. Your request hasn’t changed.</p>
              <div className={styles.controls}>
                {talk.canRetryAi ? <Button size="sm" variant="secondary" onClick={talk.retryAi}>Retry my answer</Button> : null}
                <Button size="sm" variant="quiet" onClick={talk.useGuided}>Use guided questions</Button>
                <Button size="sm" variant="quiet" onClick={talk.end}>Review and edit</Button>
              </div>
            </Notice>
          ) : null}

          {talk.refused ? (
            <Notice
              tone="warning"
              role="status"
              className={styles.notice}
              title="That one can’t be asked for on Ayllo"
              action={
                <Button size="sm" variant="secondary" onClick={() => begin({ area: talk.fields.area || undefined, name: talk.fields.name || undefined })}>
                  Ask for something else
                </Button>
              }
            >
              {allowedInsteadCopy}
            </Notice>
          ) : null}

          {!started && needsArea ? null : (
            <form className={styles.composer} onSubmit={send}>
              <Input
                ref={inputRef}
                aria-label="Type your answer"
                placeholder={started ? "Type your answer" : "Or type it: a calculator for MAT 201"}
                value={text}
                maxLength={1000}
                autoComplete="off"
                enterKeyHint="send"
                onChange={(event) => setText(event.target.value)}
                end={<IconButton icon="send" label="Send" variant="secondary" size="sm" type="submit" disabled={!text.trim() || thinking} />}
              />
            </form>
          )}

          {started ? (
            <div className={styles.controls}>
              <Button variant="secondary" size="sm" iconStart="stop" onClick={talk.interrupt} disabled={!canInterrupt}>
                {talk.orbLabel}
              </Button>
              <Button variant="quiet" size="sm" iconStart="close" onClick={talk.end}>
                End
              </Button>
            </div>
          ) : null}
        </section>

        <aside className={styles.side} aria-label="Your request so far">
          <RequestCard fields={started ? talk.fields : { ...talk.fields, area: talk.fields.area || user?.area || "", name: talk.fields.name || user?.name || "" }} live={started} title="Your request" />
          <p className={styles.small}>Nothing is posted until you check it and tap “Post my request”.</p>
        </aside>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link href={routes.ask} className={styles.back}>
      <Icon name="back" size="sm" />
      <span>Ask</span>
    </Link>
  );
}

function Header() {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>Talk to Ayllo</h1>
      <p className={styles.lead}>Tell Ayllo what you need. Ask questions, change your mind, and review your request before posting.</p>
    </header>
  );
}
