import { unstable_rethrow } from "next/navigation";

/**
 * For extras at the top of a page, which would move what people are already
 * reading if they came late. Null then, and when it fails.
 */
export async function inTime<T>(
  load: () => Promise<T>,
  milliseconds: number,
): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise<null>((resolve) => {
    timer = setTimeout(resolve, milliseconds, null);
  });
  try {
    return await Promise.race([load(), tooLate]);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load an extra for a page", error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
