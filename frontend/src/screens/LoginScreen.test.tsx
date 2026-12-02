import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { useAuth } from "../contexts/AuthContext";
import { ApiError } from "../types/ApiError";
import LoginScreen from "./LoginScreen";

jest.mock("@expo/vector-icons/Ionicons", () =>
  function MockIonicons() {
    return null;
  },
);

jest.mock("../contexts/AuthContext", () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.Mock;
const signInMock = jest.fn();
const navigateMock = jest.fn();

const screenProps = {
  navigation: { navigate: navigateMock },
  route: { key: "Login", name: "Login" },
} as unknown as ComponentProps<typeof LoginScreen>;

async function fillCredentials(username = "thiago") {
  await fireEvent.changeText(screen.getByLabelText("Usuário"), username);
  await fireEvent.changeText(screen.getByLabelText("Senha"), "segredo123");
}

describe("LoginScreen", () => {
  beforeEach(() => {
    signInMock.mockReset();
    navigateMock.mockReset();
    mockedUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      signIn: signInMock,
      signUp: jest.fn(),
      signOut: jest.fn(),
    });
  });

  it("shows the backend error message", async () => {
    signInMock.mockRejectedValue(
      new ApiError("INVALID_CREDENTIALS", "Usuário ou senha incorretos.", 401),
    );
    await render(<LoginScreen {...screenProps} />);
    await fillCredentials();

    await fireEvent.press(screen.getByLabelText("Entrar na conta"));

    expect(await screen.findByText("Usuário ou senha incorretos.")).toBeTruthy();
    expect(signInMock).toHaveBeenCalledWith("thiago", "segredo123");
  });

  it("disables the button while the login is running", async () => {
    let resolveSignIn: (() => void) | undefined;
    signInMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSignIn = resolve;
        }),
    );
    await render(<LoginScreen {...screenProps} />);
    await fillCredentials();

    const pressPromise = fireEvent.press(screen.getByLabelText("Entrar na conta"));

    await waitFor(() => expect(screen.getByTestId("login-spinner")).toBeTruthy());
    expect(screen.queryByText("Entrar")).toBeNull();

    await act(async () => {
      resolveSignIn?.();
    });
    await pressPromise;
  });

  it("validates the username before calling the service", async () => {
    await render(<LoginScreen {...screenProps} />);
    await fillCredentials("Thiago!");

    await fireEvent.press(screen.getByLabelText("Entrar na conta"));

    expect(signInMock).not.toHaveBeenCalled();
    expect(
      screen.getByText("Use de 3 a 30 letras minúsculas, números, _ ou ."),
    ).toBeTruthy();
  });

  it("opens the register screen", async () => {
    await render(<LoginScreen {...screenProps} />);

    await fireEvent.press(screen.getByLabelText("Abrir cadastro"));

    expect(navigateMock).toHaveBeenCalledWith("Register");
  });
});
