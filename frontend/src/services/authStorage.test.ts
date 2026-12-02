import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearToken, loadToken, saveToken } from "./authStorage";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

describe("authStorage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("saves and loads the token", async () => {
    await saveToken("token-1");

    await expect(loadToken()).resolves.toBe("token-1");
    await expect(AsyncStorage.getItem("vocal_finance.token")).resolves.toBe("token-1");
  });

  it("returns null when there is no token", async () => {
    await expect(loadToken()).resolves.toBeNull();
  });

  it("clears the token", async () => {
    await saveToken("token-1");

    await clearToken();

    await expect(loadToken()).resolves.toBeNull();
  });
});
