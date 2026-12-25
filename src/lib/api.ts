import axios, { AxiosError } from "axios";
import { isRefreshableAuthError, tryRefreshToken } from "./authSession";

let API = process.env.REACT_APP_API_URL || "";

const api = axios.create({
  baseURL: API,
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
  withCredentials: true, // ✅ sends httpOnly cookies on every request automatically
});

/* --------------------------------------------------
 * REQUEST INTERCEPTOR
 * No longer attaches token from localStorage — 
 * cookies are sent automatically by the browser
 * -------------------------------------------------- */
api.interceptors.request.use((config) => {
  return config;
});

/* --------------------------------------------------
 * RESPONSE INTERCEPTOR
 * Refresh missing/expired access cookies, then retry once.
 * Never refresh invalid credentials or unrelated 401 responses.
 * -------------------------------------------------- */
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ code?: string; message?: string }>) => {
    const originalRequest = error.config as (typeof error.config & { _retry?: boolean }) | undefined;
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const isRefreshRoute = originalRequest?.url?.includes("/auth/refresh");

    if (!originalRequest || isRefreshRoute) {
      return Promise.reject(error);
    }

    if (isRefreshableAuthError(status, code) && !originalRequest._retry) {
      // Mark every request, including concurrent waiters, before awaiting.
      originalRequest._retry = true;
      const refreshed = await tryRefreshToken();

      if (refreshed) {
        return api(originalRequest);
      }

      window.dispatchEvent(new Event("auth:logout"));
    } else if (
      status === 401 &&
      (code === "ACCESS_TOKEN_INVALID" ||
        (originalRequest._retry && isRefreshableAuthError(status, code)))
    ) {
      // A terminal authentication failure must not leave a stale dashboard.
      window.dispatchEvent(new Event("auth:logout"));
    }

    return Promise.reject(error);
  }
);

/* --------------------------------------------------
 * ORDERS API
 * -------------------------------------------------- */
export const ordersApi = {
  list: async () => {
    const res = await api.get("/api/orders");
    return res.data;
  },

  get: async (id: string) => {
    const res = await api.get(`/api/orders/${id}`);
    return res.data;
  },

  updateStatus: async (id: string, status: string, note?: string) => {
    const res = await api.patch(`/api/orders/${id}/status`, { status, note });
    return res.data;
  },

  updatePayment: async (id: string, status: string, method?: string) => {
    const res = await api.patch(`/api/orders/${id}/payment`, { status, method });
    return res.data;
  },

  addTracking: async (id: string, trackingNumber: string) => {
    const res = await api.post(`/api/orders/${id}/track`, { trackingNumber });
    return res.data;
  },
};


export interface ContactSubmission {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}

export const publicApi = {
  submitContact: async (payload: ContactSubmission) => {
    const res = await api.post('/api/contact', payload);
    return res.data;
  },

  submitDataDeletionRequest: async (payload: {
    contactEmail: string;
    details?: string;
  }) => {
    const res = await api.post('/api/privacy/data-deletion', payload);
    return res.data;
  },

  registerCareersInterest: async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const res = await api.post('/api/contact', {
      firstName: 'Careers',
      lastName: 'Interest',
      email: normalizedEmail,
      subject: 'Careers notification',
      message:
 'Please notify this email address when Hypnate opens new roles.',
    });
    return res.data;
  },
};

export default api;