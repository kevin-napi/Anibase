import { unstable_rethrow } from "next/navigation";

/**
 * For extras at the top of a page, which would move what people are already
 * reading if they came late. Null then, and when it fails.
 */
export async function inTime<T>(
  /** For the logs. */
  name: string,
  load: () => Promise<T>,
  milliseconds: number,
): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`Left out ${name}, as it took too long`);
      resolve(null);
    }, milliseconds);
  });
  try {
    return await Promise.race([load(), tooLate]);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(`Could not load ${name}`, error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
