import { login, register } from "./authService";

const originalFetch = globalThis.fetch;
const fetchMock = jest.fn();

describe("authService", () => {
  beforeEach(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockReset();
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  it("logs in with a JSON body", async () => {
    const responseBody = { token: "token-1", user: { id: "user-1", username: "thiago" } };
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => responseBody });

    const result = await login("Thiago", "segredo123");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toContain("/api/auth/login");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({
      username: "Thiago",
      password: "segredo123",
    });
    expect(result).toEqual(responseBody);
  });

  it("registers with a JSON body", async () => {
    const responseBody = { token: "token-2", user: { id: "user-2", username: "thiago_1" } };
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => responseBody });

    const result = await register("thiago_1", "segredo123");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toContain("/api/auth/register");
    expect(JSON.parse(init.body as string)).toEqual({
      username: "thiago_1",
      password: "segredo123",
    });
    expect(result).toEqual(responseBody);
  });
});
