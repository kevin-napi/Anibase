/** Next.js runs this once when a server starts. */
export async function register() {
  // Locally, seeing the values helps to find mistakes.
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NODE_ENV === "production"
  ) {
    const { hideValuesInLogs } = await import("./lib/log");
    hideValuesInLogs();
  }
}
