import { ApiError } from "../types/ApiError";
import type { VoiceDebug } from "../types/VoiceDebug";

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000";

export const NETWORK_ERROR_MESSAGE = "Sem conexão com o servidor";

const PUBLIC_AUTH_PATHS = ["/api/auth/login", "/api/auth/register"];

type ApiErrorResponse = {
  error?: {
    code?: string;
    message?: string;
  };
  debug?: VoiceDebug;
};

let authToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function isPublicAuthPath(path: string): boolean {
  return PUBLIC_AUTH_PATHS.includes(path);
}

function buildHeaders(path: string, options?: RequestInit): Headers {
  const headers = new Headers(options?.headers);

  if (authToken && !isPublicAuthPath(path)) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }

  return headers;
}

function handleUnauthorized(path: string, status: number) {
  if (status === 401 && authToken && !isPublicAuthPath(path)) {
    unauthorizedHandler?.();
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function createApiError(errorResponse: ApiErrorResponse | null, status: number): ApiError {
  return new ApiError(
    errorResponse?.error?.code ?? "UNKNOWN_ERROR",
    errorResponse?.error?.message ?? "Não foi possível concluir a solicitação.",
    status,
    errorResponse?.debug,
  );
}

function createNetworkError(): ApiError {
  return new ApiError("NETWORK_ERROR", NETWORK_ERROR_MESSAGE, 0);
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers: buildHeaders(path, options) });
  } catch {
    throw createNetworkError();
  }

  if (!response.ok) {
    let errorResponse: ApiErrorResponse | null = null;

    try {
      errorResponse = (await response.json()) as ApiErrorResponse;
    } catch {
      errorResponse = null;
    }

    handleUnauthorized(path, response.status);

    throw createApiError(errorResponse, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function requestJson<T>(path: string, method: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function uploadFormData<T>(path: string, formData: FormData): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", `${API_URL}${path}`);

    if (authToken && !isPublicAuthPath(path)) {
      xhr.setRequestHeader("Authorization", `Bearer ${authToken}`);
    }

    xhr.onload = () => {
      const body = parseJson(xhr.responseText);

      if (xhr.status >= 200 && xhr.status < 300 && body !== null) {
        resolve(body as T);
        return;
      }

      handleUnauthorized(path, xhr.status);

      reject(createApiError(body as ApiErrorResponse | null, xhr.status));
    };

    xhr.onerror = () => reject(createNetworkError());
    xhr.ontimeout = () => reject(createNetworkError());

    xhr.send(formData);
  });
}
