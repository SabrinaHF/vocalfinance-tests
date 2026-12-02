import { ApiError } from "../types/ApiError";
import type { VoiceDebug } from "../types/VoiceDebug";
import {
  request,
  requestJson,
  setAuthToken,
  setUnauthorizedHandler,
  uploadFormData,
} from "./api";
import { FakeXmlHttpRequest, installFakeXmlHttpRequest } from "./support/fakeXmlHttpRequest";

const originalFetch = globalThis.fetch;
const fetchMock = jest.fn();

describe("request", () => {
  beforeEach(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockReset();
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  it("throws ApiError with the backend code and message", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        error: { code: "NOT_UNDERSTOOD", message: "Não entendi o gasto." },
      }),
    });

    const error = await request("/api/financial-records").catch((value: unknown) => value);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: "NOT_UNDERSTOOD",
      message: "Não entendi o gasto.",
      status: 422,
    });
  });

  it("throws ApiError with a fallback message when the body is not JSON", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error("Invalid JSON");
      },
    });

    const error = await request("/api/financial-records").catch((value: unknown) => value);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: "UNKNOWN_ERROR",
      message: "Não foi possível concluir a solicitação.",
      status: 500,
    });
  });

  it("exposes debug data from error responses", async () => {
    const debug = { version: 1, outcome: "rejected" } as unknown as VoiceDebug;
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        error: { code: "NOT_FINANCIAL", message: "Isso não parece um gasto." },
        debug,
      }),
    });

    const error = await request("/api/voice-records").catch((value: unknown) => value);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ debug });
  });
});

describe("request network failures", () => {
  beforeEach(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockReset();
  });

  it("turns a rejected fetch into a NETWORK_ERROR ApiError", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    const error = await request("/api/financial-records").catch((value: unknown) => value);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: "NETWORK_ERROR",
      message: "Sem conexão com o servidor",
      status: 0,
    });
  });
});

describe("uploadFormData", () => {
  let restoreXmlHttpRequest: () => void;

  afterEach(() => {
    restoreXmlHttpRequest();
    setAuthToken(null);
    setUnauthorizedHandler(null);
  });

  it("resolves with the parsed JSON body on success", async () => {
    restoreXmlHttpRequest = installFakeXmlHttpRequest({
      kind: "response",
      status: 201,
      responseText: JSON.stringify({ id: "record-1" }),
    });

    const result = await uploadFormData("/api/voice-records", new FormData());

    expect(result).toEqual({ id: "record-1" });
  });

  it("throws ApiError with the backend code, message and debug", async () => {
    const debug = { version: 1, outcome: "rejected" };
    restoreXmlHttpRequest = installFakeXmlHttpRequest({
      kind: "response",
      status: 422,
      responseText: JSON.stringify({
        error: { code: "NOT_UNDERSTOOD", message: "Não entendi o gasto." },
        debug,
      }),
    });

    const error = await uploadFormData("/api/voice-records", new FormData()).catch(
      (value: unknown) => value,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: "NOT_UNDERSTOOD",
      message: "Não entendi o gasto.",
      status: 422,
      debug,
    });
  });

  it("throws a generic ApiError when the error body is not JSON", async () => {
    restoreXmlHttpRequest = installFakeXmlHttpRequest({
      kind: "response",
      status: 502,
      responseText: "<html>Bad gateway</html>",
    });

    const error = await uploadFormData("/api/voice-records", new FormData()).catch(
      (value: unknown) => value,
    );

    expect(error).toMatchObject({ code: "UNKNOWN_ERROR", status: 502 });
  });

  it("throws NETWORK_ERROR when the request fails to reach the server", async () => {
    restoreXmlHttpRequest = installFakeXmlHttpRequest({ kind: "networkError" });

    const error = await uploadFormData("/api/voice-records", new FormData()).catch(
      (value: unknown) => value,
    );

    expect(error).toMatchObject({ code: "NETWORK_ERROR", status: 0 });
  });

  it("throws NETWORK_ERROR on timeout", async () => {
    restoreXmlHttpRequest = installFakeXmlHttpRequest({ kind: "timeout" });

    const error = await uploadFormData("/api/voice-records", new FormData()).catch(
      (value: unknown) => value,
    );

    expect(error).toMatchObject({ code: "NETWORK_ERROR", status: 0 });
  });

  it("sends the bearer token and calls the unauthorized handler on 401", async () => {
    const handler = jest.fn();
    setAuthToken("token-1");
    setUnauthorizedHandler(handler);
    restoreXmlHttpRequest = installFakeXmlHttpRequest({
      kind: "response",
      status: 401,
      responseText: JSON.stringify({
        error: { code: "UNAUTHORIZED", message: "Sessão expirada. Entre novamente." },
      }),
    });

    await uploadFormData("/api/voice-records", new FormData()).catch(() => undefined);

    const [xhr] = FakeXmlHttpRequest.instances;

    expect(xhr.headers).toEqual({ Authorization: "Bearer token-1" });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe("authorization", () => {
  beforeEach(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  });

  afterEach(() => {
    setAuthToken(null);
    setUnauthorizedHandler(null);
  });

  it("sends the bearer token and keeps the caller headers", async () => {
    setAuthToken("token-1");

    await request("/api/financial-records", { headers: { "X-Custom": "1" } });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);

    expect(headers.get("Authorization")).toBe("Bearer token-1");
    expect(headers.get("X-Custom")).toBe("1");
  });

  it("calls the unauthorized handler on a 401 with a token", async () => {
    const handler = jest.fn();
    setAuthToken("token-1");
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        error: { code: "UNAUTHORIZED", message: "Sessão expirada. Entre novamente." },
      }),
    });

    const error = await request("/api/financial-records").catch((value: unknown) => value);

    expect(error).toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not call the handler on a 401 without a token", async () => {
    const handler = jest.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        error: { code: "UNAUTHORIZED", message: "Sessão expirada. Entre novamente." },
      }),
    });

    await request("/api/financial-records").catch(() => undefined);

    expect(handler).not.toHaveBeenCalled();
  });

  it("never sends the bearer nor calls the handler on login and register", async () => {
    const handler = jest.fn();
    setAuthToken("token-1");
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        error: { code: "INVALID_CREDENTIALS", message: "Usuário ou senha incorretos." },
      }),
    });

    await requestJson("/api/auth/login", "POST", { username: "a", password: "b" }).catch(
      () => undefined,
    );
    await requestJson("/api/auth/register", "POST", { username: "a", password: "b" }).catch(
      () => undefined,
    );

    for (const [, init] of fetchMock.mock.calls as [string, RequestInit][]) {
      expect(new Headers(init.headers).get("Authorization")).toBeNull();
    }

    expect(handler).not.toHaveBeenCalled();
  });

  it("requestJson sends JSON and the serialized body", async () => {
    await requestJson("/api/auth/login", "POST", { username: "thiago" });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ username: "thiago" }));
  });

  it("resolves undefined for a 204 response", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 204,
      json: async () => {
        throw new Error("No body");
      },
    });

    await expect(request("/api/financial-records/record-1", { method: "DELETE" })).resolves
      .toBeUndefined();
  });
});
