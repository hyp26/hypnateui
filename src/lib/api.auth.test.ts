import api from "./api";
import { tryRefreshToken } from "./authSession";
import { useAuthStore } from "../stores/useAuthStore";
import { waitFor } from "@testing-library/react";

const originalAdapter = api.defaults.adapter;
const originalFetch = global.fetch;
const mockFetch = jest.fn();

function unauthorized(config: any, code?: string) {
  return Promise.reject({ config, response: { status: 401, data: { code } } });
}

function ok(config: any) {
  return Promise.resolve({ config, status: 200, statusText: "OK", headers: {}, data: { success: true } });
}

beforeEach(() => {
  mockFetch.mockReset();
  global.fetch = mockFetch as typeof fetch;
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  global.fetch = originalFetch;
  useAuthStore.setState({ user: null, isAuthenticated: false, authInitialized: false });
});

describe("access-cookie recovery", () => {
  it.each(["ACCESS_TOKEN_MISSING", "TOKEN_EXPIRED"])(
    "refreshes %s and retries an authenticated Telegram request once",
    async (code) => {
      mockFetch.mockResolvedValue({ ok: true });
      const adapter = jest.fn((config: any) =>
        config._retry ? ok(config) : unauthorized(config, code)
      );
      api.defaults.adapter = adapter;
      const result = await api.post("/api/channels/telegram", { botToken: "123456:fake_token" });
      expect(result.data.success).toBe(true);
      expect(adapter).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/auth\/refresh$/), {
        method: "POST", credentials: "include",
      });
    }
  );

  it("shares one refresh between concurrent requests and the profile bootstrap helper", async () => {
    let finish!: (value: { ok: boolean }) => void;
    mockFetch.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const adapter = jest.fn((config: any) =>
      config._retry ? ok(config) : unauthorized(config, "ACCESS_TOKEN_MISSING")
    );
    api.defaults.adapter = adapter;
    const bootstrap = tryRefreshToken();
    const telegram = api.post("/api/channels/telegram", {});
    const notifications = api.get("/api/notifications");
    await waitFor(() => expect(adapter).toHaveBeenCalledTimes(2));
    expect(mockFetch).toHaveBeenCalledTimes(1);
    finish({ ok: true });
    await Promise.all([bootstrap, telegram, notifications]);
    expect(adapter).toHaveBeenCalledTimes(4);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("does not refresh invalid authentication or unrelated unauthorized errors", async () => {
    for (const code of ["ACCESS_TOKEN_INVALID", undefined]) {
      api.defaults.adapter = (config: any) => unauthorized(config, code);
      await expect(api.get("/api/notifications")).rejects.toBeDefined();
    }
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("ends the session when refresh fails, without replaying the request", async () => {
    mockFetch.mockResolvedValue({ ok: false });
    const adapter = jest.fn((config: any) => unauthorized(config, "ACCESS_TOKEN_MISSING"));
    api.defaults.adapter = adapter;
    const onLogout = jest.fn();
    window.addEventListener("auth:logout", onLogout);
    try {
      await expect(api.get("/api/notifications")).rejects.toBeDefined();
      expect(adapter).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(onLogout).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("auth:logout", onLogout);
    }
  });

  it("does not loop if the retried request is still unauthorized", async () => {
    mockFetch.mockResolvedValue({ ok: true });
    const adapter = jest.fn((config: any) => unauthorized(config, "TOKEN_EXPIRED"));
    api.defaults.adapter = adapter;
    await expect(api.get("/api/notifications")).rejects.toBeDefined();
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("restores the profile when the access cookie has expired and been removed", async () => {
    const user = { id: 1, name: "Test", email: "test@example.com", role: "SELLER" };
    mockFetch
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ code: "ACCESS_TOKEN_MISSING" }) })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true, json: async () => user });
    await useAuthStore.getState().loadProfile();
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(useAuthStore.getState()).toMatchObject({ user, isAuthenticated: true, authInitialized: true });
  });
});
