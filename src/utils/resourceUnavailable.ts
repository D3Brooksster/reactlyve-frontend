// A failed connection can leave the last view on screen. Lost access cannot.
export function resourceUnavailable(error: unknown) {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  return status === 401 || status === 403 || status === 404 || status === 410;
}
