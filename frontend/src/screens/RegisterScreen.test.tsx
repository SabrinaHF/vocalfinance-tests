import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { useAuth } from "../contexts/AuthContext";
import RegisterScreen from "./RegisterScreen";

jest.mock("@expo/vector-icons/Ionicons", () =>
  function MockIonicons() {
    return null;
  },
);

jest.mock("../contexts/AuthContext", () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.Mock;
const signUpMock = jest.fn();
const navigateMock = jest.fn();

const screenProps = {
  navigation: { navigate: navigateMock },
  route: { key: "Register", name: "Register" },
} as unknown as ComponentProps<typeof RegisterScreen>;

async function fillForm(password: string, confirmation: string) {
  await fireEvent.changeText(screen.getByLabelText("Usuário"), "thiago_1");
  await fireEvent.changeText(screen.getByLabelText("Senha"), password);
  await fireEvent.changeText(screen.getByLabelText("Confirmar senha"), confirmation);
}

describe("RegisterScreen", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    navigateMock.mockReset();
    mockedUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      signIn: jest.fn(),
      signUp: signUpMock,
      signOut: jest.fn(),
    });
  });

  it("does not call the service when the passwords differ", async () => {
    await render(<RegisterScreen {...screenProps} />);
    await fillForm("segredo123", "segredo456");

    await fireEvent.press(screen.getByLabelText("Criar conta"));

    expect(signUpMock).not.toHaveBeenCalled();
    expect(screen.getByText("As senhas não conferem.")).toBeTruthy();
  });

  it("creates the account with matching passwords", async () => {
    signUpMock.mockResolvedValue(undefined);
    await render(<RegisterScreen {...screenProps} />);
    await fillForm("segredo123", "segredo123");

    await fireEvent.press(screen.getByLabelText("Criar conta"));

    expect(signUpMock).toHaveBeenCalledWith("thiago_1", "segredo123");
  });

  it("returns to the login screen", async () => {
    await render(<RegisterScreen {...screenProps} />);

    await fireEvent.press(screen.getByLabelText("Voltar para o login"));

    expect(navigateMock).toHaveBeenCalledWith("Login");
  });
});
