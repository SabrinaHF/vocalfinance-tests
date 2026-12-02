import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { clearToken, loadToken, saveToken } from "../services/authStorage";
import { getMe, login } from "../services/authService";
import { ApiError } from "../types/ApiError";
import { AuthProvider, useAuth } from "./AuthContext";

jest.mock("../services/authStorage", () => ({
  loadToken: jest.fn(),
  saveToken: jest.fn(),
  clearToken: jest.fn(),
}));

jest.mock("../services/authService", () => ({
  getMe: jest.fn(),
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn(),
}));

const mockedLoadToken = loadToken as jest.Mock;
const mockedSaveToken = saveToken as jest.Mock;
const mockedClearToken = clearToken as jest.Mock;
const mockedGetMe = getMe as jest.Mock;
const mockedLogin = login as jest.Mock;

const user = { id: "user-1", username: "thiago" };

function Probe() {
  const { user: currentUser, isLoading, signIn } = useAuth();

  return (
    <>
      <Text>{isLoading ? "loading" : currentUser ? `Olá, ${currentUser.username}` : "anon"}</Text>
      <Pressable accessibilityRole="button" onPress={() => signIn("thiago", "segredo123")}>
        <Text>entrar</Text>
      </Pressable>
    </>
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    mockedLoadToken.mockReset();
    mockedSaveToken.mockReset().mockResolvedValue(undefined);
    mockedClearToken.mockReset().mockResolvedValue(undefined);
    mockedGetMe.mockReset();
    mockedLogin.mockReset();
  });

  it("restores the session from a stored token", async () => {
    mockedLoadToken.mockResolvedValue("token-1");
    mockedGetMe.mockResolvedValue(user);

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText("Olá, thiago")).toBeTruthy();
    expect(mockedGetMe).toHaveBeenCalledTimes(1);
  });

  it("clears the token when getMe answers 401", async () => {
    mockedLoadToken.mockResolvedValue("token-1");
    mockedGetMe.mockRejectedValue(
      new ApiError("UNAUTHORIZED", "Sessão expirada. Entre novamente.", 401),
    );

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText("anon")).toBeTruthy();
    expect(mockedClearToken).toHaveBeenCalledTimes(1);
  });

  it("keeps the stored token on a network failure", async () => {
    mockedLoadToken.mockResolvedValue("token-1");
    mockedGetMe.mockRejectedValue(new ApiError("NETWORK_ERROR", "Sem conexão com o servidor", 0));

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText("anon")).toBeTruthy();
    expect(mockedClearToken).not.toHaveBeenCalled();
  });

  it("shows the login screen when there is no stored token", async () => {
    mockedLoadToken.mockResolvedValue(null);

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText("anon")).toBeTruthy();
    expect(mockedGetMe).not.toHaveBeenCalled();
  });

  it("saves the token and sets the user on sign in", async () => {
    mockedLoadToken.mockResolvedValue(null);
    mockedLogin.mockResolvedValue({ token: "token-2", user });

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await act(async () => {
      await fireEvent.press(screen.getByText("entrar"));
    });

    expect(mockedLogin).toHaveBeenCalledWith("thiago", "segredo123");
    expect(mockedSaveToken).toHaveBeenCalledWith("token-2");
    expect(screen.getByText("Olá, thiago")).toBeTruthy();
  });
});
