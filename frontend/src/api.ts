import axios from "axios";

export const api = axios.create({ baseURL: "/api" });

api.interceptors.request.use((c) => {
  const t = localStorage.getItem("token");
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});

api.interceptors.response.use(
  (r) => r,
  async (e) => {
    const orig = e.config;
    if (e.response?.status === 401 && !orig?._retry && !String(orig?.url).includes("/auth/guest")) {
      orig._retry = true;
      localStorage.removeItem("token");
      const r = await api.post("/auth/guest");
      localStorage.setItem("token", r.data.access_token);
      orig.headers.Authorization = `Bearer ${r.data.access_token}`;
      return api(orig);
    }
    return Promise.reject(e);
  }
);

export const errMsg = (e: any): string => {
  const d = e?.response?.data?.detail;
  return typeof d === "string"
    ? d
    : Array.isArray(d)
    ? d.map((x: any) => `${x.loc?.slice(-1)}: ${x.msg}`).join("; ")
    : "Something went wrong. Please try again.";
};

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);

export const dmy = (s?: string | null) => (s ? new Date(s).toLocaleDateString("en-GB") : "—");
