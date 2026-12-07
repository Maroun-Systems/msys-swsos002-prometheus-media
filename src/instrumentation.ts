/* At server start (docs/MEDIA.md, section 8): recover the queue after a
   stop, clean up, and start any waiting download. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startRunner } = await import("./lib/queue");
  // const { startRunner } = await import("./lib/runner");
  await startRunner();
}
