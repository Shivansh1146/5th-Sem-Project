import { generateId, sleep } from "../lib/utils";
import {
  generateMockResponse,
  mockAnalytics,
  mockChatSummaries,
  mockChats,
  mockDocuments,
  mockUsers,
} from "../mocks/data";
import {
  type AnalyticsData,
  type AuthResponse,
  type Chat,
  type ChatSummary,
  type DocumentContent,
  type DocumentListParams,
  type FeedbackValue,
  type Message,
  type PaginatedDocuments,
  type QueryFilters,
  type User,
} from "../types";

const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
export const IS_MOCK_MODE = USE_MOCK;
const envApiBase = import.meta.env.VITE_API_BASE_URL;
function resolveApiBase(): string {
  const raw = envApiBase?.trim();
  let base =
    raw && !(import.meta.env.PROD && raw.includes("localhost"))
      ? raw
      : import.meta.env.PROD
      ? "/api/v1"
      : "http://localhost:8000/api/v1";

  // Avoid mixed-content failures when the app is served over HTTPS.
  if (
    typeof window !== "undefined" &&
    window.location.protocol === "https:" &&
    base.startsWith("http://")
  ) {
    base = base.replace("http://", "https://");
  }

  return base.replace(/\/+$/, "");
}

const API_BASE = resolveApiBase();

// ─── Real HTTP helper (used when USE_MOCK = false) ────────────────────────────

async function http<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("rag_token");
  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (
    options?.body &&
    !(options.body instanceof FormData) &&
    !headers["Content-Type"]
  ) {
    headers["Content-Type"] = "application/json";
  }

  const url = `${API_BASE}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      `Cannot reach server at ${API_BASE}. Set VITE_API_BASE_URL to your live backend URL (https://.../api/v1).`
    );
  }

  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem("rag_token");
      localStorage.removeItem("acadiq-auth");
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    const err = await res
      .json()
      .catch(() => ({ message: `Request failed (HTTP ${res.status})` }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function login(
  email: string,
  password: string,
  role: "student" | "admin"
): Promise<AuthResponse> {
  if (USE_MOCK) {
    await sleep(600);
    const user = role === "admin" ? mockUsers.admin : mockUsers.student;
    return { user: { ...user, email }, token: `mock-token-${generateId()}` };
  }
  return http<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, role }),
  });
}

export async function signup(
  name: string,
  email: string,
  password: string,
  role: "student" | "admin"
): Promise<AuthResponse> {
  if (USE_MOCK) {
    await sleep(600);
    const base = role === "admin" ? mockUsers.admin : mockUsers.student;
    return {
      user: { ...base, name, email, id: generateId() },
      token: `mock-token-${generateId()}`,
    };
  }
  return http<AuthResponse>("/auth/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password, role }),
  });
}

export async function resetPassword(
  email: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  if (USE_MOCK) {
    await sleep(500);
    return { success: true, message: "Password updated successfully" };
  }
  return http<{ success: boolean; message: string }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, newPassword }),
  });
}

export async function getMe(): Promise<{ user: User }> {
  if (USE_MOCK) {
    return { user: mockUsers.student };
  }
  return http<{ user: User }>("/auth/me");
}

export async function updateProfile(
  updates: Partial<
    Pick<
      User,
      "name" | "email" | "department" | "semester" | "notificationsEnabled"
    >
  >
): Promise<{ user: User }> {
  if (USE_MOCK) {
    await sleep(400);
    return { user: { ...mockUsers.student, ...updates } };
  }
  return http<{ user: User }>("/auth/profile", {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

// ─── Chat / Query ─────────────────────────────────────────────────────────────

export async function getChatHistory(): Promise<ChatSummary[]> {
  if (USE_MOCK) {
    await sleep(300);
    return [...mockChatSummaries];
  }
  return http<ChatSummary[]>("/chats");
}

export async function getChat(id: string): Promise<Chat> {
  if (USE_MOCK) {
    await sleep(200);
    const chat = mockChats.find((c) => c.id === id);
    if (!chat) throw new Error("Chat not found");
    return { ...chat, messages: [...chat.messages] };
  }
  return http<Chat>(`/chats/${id}`);
}

export async function deleteChat(id: string): Promise<void> {
  if (USE_MOCK) {
    await sleep(200);
    return;
  }
  return http<void>(`/chats/${id}`, { method: "DELETE" });
}

export async function clearChatHistory(): Promise<void> {
  if (USE_MOCK) {
    await sleep(200);
    return;
  }
  return http<void>("/chats", { method: "DELETE" });
}

export async function renameChat(id: string, title: string): Promise<void> {
  if (USE_MOCK) {
    await sleep(200);
    return;
  }
  return http<void>(`/chats/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function createChat(): Promise<Chat> {
  if (USE_MOCK) {
    await sleep(200);
    return {
      id: `chat-${generateId()}`,
      title: "New Chat",
      userId: "user-1",
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
  return http<Chat>("/chats", { method: "POST" });
}

export async function sendQuery(
  chatId: string,
  query: string,
  filters?: QueryFilters,
  options?: { regenerate?: boolean }
): Promise<{ userMessage: Message; assistantMessage: Message }> {
  if (USE_MOCK) {
    await sleep(800 + Math.random() * 400);
    const now = new Date().toISOString();
    const mockResp = generateMockResponse(query);
    const userMsg: Message = {
      id: `msg-${generateId()}`,
      chatId,
      role: "user",
      content: query,
      timestamp: now,
    };
    const assistantMsg: Message = {
      id: `msg-${generateId()}`,
      chatId,
      role: "assistant",
      content: mockResp.content,
      citations: mockResp.citations,
      confidence: mockResp.confidence,
      timestamp: new Date(Date.now() + 1000).toISOString(),
    };
    return { userMessage: userMsg, assistantMessage: assistantMsg };
  }
  return http<{ userMessage: Message; assistantMessage: Message }>(
    `/chats/${chatId}/query`,
    {
      method: "POST",
      body: JSON.stringify({ query, filters, regenerate: options?.regenerate }),
    }
  );
}

// ─── Documents ────────────────────────────────────────────────────────────────

export async function listDocuments(
  params?: DocumentListParams
): Promise<PaginatedDocuments> {
  if (USE_MOCK) {
    await sleep(300);
    let docs = [...mockDocuments];
    if (params?.search) {
      const q = params.search.toLowerCase();
      docs = docs.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q)
      );
    }
    if (params?.category)
      docs = docs.filter((d) => d.category === params.category);
    if (params?.department && params.department !== "All Departments")
      docs = docs.filter((d) => d.department === params.department);
    if (params?.status) docs = docs.filter((d) => d.status === params.status);

    if (params?.sortBy) {
      const dir = params.sortDir === "desc" ? -1 : 1;
      docs.sort((a, b) => {
        const va = (a as unknown as Record<string, unknown>)[params.sortBy!];
        const vb = (b as unknown as Record<string, unknown>)[params.sortBy!];
        if (typeof va === "string" && typeof vb === "string")
          return va.localeCompare(vb) * dir;
        if (typeof va === "number" && typeof vb === "number")
          return (va - vb) * dir;
        return 0;
      });
    }

    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = docs.length;
    const paginated = docs.slice((page - 1) * pageSize, page * pageSize);
    return {
      data: paginated,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  const sp = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        sp.set(key, String(value));
      }
    });
  }
  const qs = sp.toString();
  return http<PaginatedDocuments>(`/documents${qs ? `?${qs}` : ""}`);
}

export async function getDocumentContent(id: string): Promise<DocumentContent> {
  if (USE_MOCK) {
    await sleep(200);
    const doc = mockDocuments.find((d) => d.id === id) ?? mockDocuments[0];
    return {
      ...doc,
      extractedText: doc.description ?? "Preview not available in mock mode.",
      pages: [
        {
          num: 1,
          text: doc.description ?? "Preview not available in mock mode.",
        },
      ],
    };
  }
  return http<DocumentContent>(`/documents/${id}/content`);
}

export async function downloadDocument(
  id: string,
  filename: string
): Promise<void> {
  if (USE_MOCK) {
    throw new Error("File download requires the backend server");
  }
  const token = localStorage.getItem("rag_token");
  const res = await fetch(`${API_BASE}/documents/${id}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem("rag_token");
      localStorage.removeItem("acadiq-auth");
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    const err = await res.json().catch(() => ({ message: "Download failed" }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function uploadDocument(
  file: File,
  meta: { category: string; department: string; semester?: number },
  onProgress?: (pct: number) => void
): Promise<void> {
  if (USE_MOCK) {
    for (let i = 0; i <= 100; i += 20) {
      await sleep(100);
      onProgress?.(i);
    }
    return;
  }
  const form = new FormData();
  form.append("file", file);
  form.append("category", meta.category);
  form.append("department", meta.department);
  if (meta.semester) form.append("semester", String(meta.semester));

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/documents/upload`);
    const token = localStorage.getItem("rag_token");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable)
        onProgress?.(Math.round((e.loaded / e.total) * 100));
    });
    xhr.onload = () => {
      if (xhr.status < 400) {
        resolve();
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText);
          reject(new Error(parsed.message || "Upload failed"));
        } catch {
          reject(
            new Error(xhr.responseText || `Upload failed (HTTP ${xhr.status})`)
          );
        }
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(form);
  });
}

export async function deleteDocument(id: string): Promise<void> {
  if (USE_MOCK) {
    await sleep(300);
    return;
  }
  return http<void>(`/documents/${id}`, { method: "DELETE" });
}

export async function reindexDocument(id: string): Promise<void> {
  if (USE_MOCK) {
    await sleep(400);
    return;
  }
  return http<void>(`/documents/${id}/reindex`, { method: "POST" });
}

// ─── Analytics ────────────────────────────────────────────────────────────────

export async function getAnalytics(): Promise<AnalyticsData> {
  if (USE_MOCK) {
    await sleep(400);
    return mockAnalytics;
  }
  return http<AnalyticsData>("/analytics");
}

// ─── Feedback ─────────────────────────────────────────────────────────────────

export async function submitFeedback(
  messageId: string,
  value: FeedbackValue
): Promise<void> {
  if (USE_MOCK) {
    await sleep(200);
    return;
  }
  return http<void>("/feedback", {
    method: "POST",
    body: JSON.stringify({ messageId, value }),
  });
}
