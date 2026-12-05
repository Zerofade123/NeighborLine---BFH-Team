import type { Metadata } from "next";
import { Suspense } from "react";

import { BoardSkeleton, BoardView } from "./_components/BoardView";

export const metadata: Metadata = {
  title: "Browse",
  description: "Free textbooks, food and everyday things, shared between CUNY students and neighbors.",
};

/** /board: the public board. The filters live in the URL, read on the client. */
export default function BoardPage() {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <BoardView />
    </Suspense>
  );
}
