"use client";

import { Container, PageHeader } from "@/components/ayllo/Page";
import { SignInGate } from "@/components/ayllo/SignInGate";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";

import styles from "../page.module.css";
import { GiveForm } from "./GiveForm";

function GiveSkeleton() {
  return (
    <SkeletonGroup label="Loading the form" className={styles.skeleton}>
      <Skeleton width="30%" />
      <Skeleton variant="block" height="calc(var(--space-12) * 3)" />
      <Skeleton width="45%" />
      <Skeleton variant="block" height="var(--control-md)" />
      <Skeleton variant="block" height="var(--control-md)" />
    </SkeletonGroup>
  );
}

export function GiveView() {
  return (
    <Container size="narrow">
      <PageHeader title="Give an item" description="A photo, a few words, a quick check. Neighbors who asked for it are told." />
      <SignInGate
        title="Sign in to give an item"
        description="Posting needs an account, so neighbors know who is giving. Phone optional. Calls only if you opt in."
        icon="gift"
        fallback={<GiveSkeleton />}
      >
        <GiveForm />
      </SignInGate>
    </Container>
  );
}
