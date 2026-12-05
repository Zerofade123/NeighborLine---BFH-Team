// Work that continues after the response has been sent (the call queue dispatch).
// On Vercel `after()` keeps the function alive until the task settles.

/** Runs `task` once the current response is sent. Errors are contained: they never reach the request. */
export async function afterResponse(task: () => Promise<unknown>): Promise<void> {
  const safe = async () => { try { await task(); } catch { console.error("Ayllo background task could not complete."); } };
  try {
    const { after } = await import("next/server");
    after(safe);
  } catch {
    // Outside a request (scripts, tests): run it now, without blocking the caller.
    void safe();
  }
}
