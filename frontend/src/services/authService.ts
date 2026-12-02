import type { AuthResponse, AuthUser } from "../types/Auth";
import { request, requestJson } from "./api";

export function register(username: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>("/api/auth/register", "POST", { username, password });
}

export function login(username: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>("/api/auth/login", "POST", { username, password });
}

export function logout(): Promise<void> {
  return request<void>("/api/auth/logout", { method: "POST" });
}

export function getMe(): Promise<AuthUser> {
  return request<AuthUser>("/api/auth/me");
}
