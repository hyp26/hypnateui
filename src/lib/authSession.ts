const API = process.env.REACT_APP_API_URL || "";

// Both the Axios client and the profile bootstrap use this one refresh
// operation. Refresh tokens rotate, so concurrent refreshes in one tab
// would otherwise invalidate one another.
let pendingRefresh: Promise<boolean> | null = null;

export const isRefreshableAuthError = (status?: number, code?: string): boolean =>
  status === 401 && (code === "TOKEN_EXPIRED" || code === "ACCESS_TOKEN_MISSING");

export const tryRefreshToken = (): Promise<boolean> => {
  if (!pendingRefresh) {
    pendingRefresh = (async () => {
      try {
        const response = await fetch(`${API}/api/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });
        return response.ok;
      } catch {
        return false;
      }
    })().finally(() => {
      pendingRefresh = null;
    });
  }
  return pendingRefresh;
};
