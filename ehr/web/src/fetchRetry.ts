// A request that couldn't reach the server, or got a server error (5xx), is tried again: three tries
// in all, half a second then a second apart. Anything else, and the last try, is returned or thrown
// as it is, so the caller shows the error once.
export async function fetchRetry(url: string, init?: RequestInit, tries = 3): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.status < 500 || attempt >= tries) return response;
    } catch (error) {
      if (init?.signal?.aborted || attempt >= tries) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** (attempt - 1)));
  }
}
