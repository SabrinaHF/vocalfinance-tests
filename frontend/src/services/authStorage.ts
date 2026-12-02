import AsyncStorage from "@react-native-async-storage/async-storage";

const TOKEN_KEY = "vocal_finance.token";

export function loadToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export function saveToken(token: string): Promise<void> {
  return AsyncStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): Promise<void> {
  return AsyncStorage.removeItem(TOKEN_KEY);
}
