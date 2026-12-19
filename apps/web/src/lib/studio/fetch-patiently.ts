/** Attente entre deux essais quand les lectures sont rationnées, et nombre d'essais */
const WAIT_MS = 10_000;
const MAX_WAITS = 12;

/** Lectures rationnées pour tout le site (429) : on attend son tour plutôt que d'échouer */
export async function fetchPatiently(url: string): Promise<Response> {
  let res = await fetch(url);
  for (let i = 0; res.status === 429 && i < MAX_WAITS; i++) {
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    res = await fetch(url);
  }
  return res;
}
