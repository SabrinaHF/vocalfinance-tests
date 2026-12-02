import { Platform } from "react-native";
import type { FinancialRecord, FinancialRecordList } from "../types/FinancialRecord";
import {
  deleteRecord,
  getCategories,
  getRecords,
  getSummary,
  sendVoiceRecord,
  updateRecord,
} from "./recordService";
import {
  FakeXmlHttpRequest,
  installFakeXmlHttpRequest,
} from "./support/fakeXmlHttpRequest";

const originalFetch = globalThis.fetch;
const fetchMock = jest.fn();

const savedRecord: FinancialRecord = {
  id: "record-1",
  type: "expense",
  category: "food",
  category_label: "Alimentação",
  item: "café",
  quantity: "3",
  unit_price: "5.00",
  total: "15.00",
  currency: "BRL",
  transcript: "comprei três cafés de cinco reais",
  normalized_text: null,
  created_at: "2026-05-16T12:00:00",
};

describe("recordService", () => {
  let restoreXmlHttpRequest: () => void;

  beforeEach(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockReset();
    restoreXmlHttpRequest = installFakeXmlHttpRequest({
      kind: "response",
      status: 201,
      responseText: JSON.stringify(savedRecord),
    });
  });

  afterEach(() => {
    restoreXmlHttpRequest();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  it("requests records with the search, limit and offset", async () => {
    const responseBody: FinancialRecordList = { items: [], limit: 20, offset: 0 };
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => responseBody,
    });

    const result = await getRecords({ q: "café", limit: 20, offset: 0 });
    const requestedUrl = fetchMock.mock.calls[0][0] as string;

    expect(result).toEqual(responseBody);
    expect(requestedUrl).toContain("/api/financial-records?");
    expect(requestedUrl).toContain("q=caf%C3%A9");
    expect(requestedUrl).toContain("limit=20");
    expect(requestedUrl).toContain("offset=0");
  });

  it("sends a web recording as audio.webm", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const blob = new Blob(["audio"], { type: "audio/webm" });
    const appendSpy = jest.spyOn(FormData.prototype, "append");
    fetchMock
      .mockResolvedValueOnce({ ok: true, blob: async () => blob })
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => savedRecord });

    const result = await sendVoiceRecord("blob:http://localhost/audio");

    expect(result).toEqual(savedRecord);
    expect(appendSpy).toHaveBeenCalledWith("file", blob, "audio.webm");
    expect(fetchMock.mock.calls[0][0]).toBe("blob:http://localhost/audio");
    expect(fetchMock.mock.calls[1][0]).toContain("/api/voice-records");
    expect(new Headers(fetchMock.mock.calls[1][1].headers).get("Authorization")).toBeNull();
  });

  it("sends a native recording as audio.m4a", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const appendSpy = jest.spyOn(FormData.prototype, "append");

    const result = await sendVoiceRecord("file:///audio.m4a");

    expect(appendSpy).toHaveBeenCalledWith("file", {
      uri: "file:///audio.m4a",
      name: "audio.m4a",
      type: "audio/m4a",
    });
    expect(result).toEqual(savedRecord);
  });

  it("uploads a native recording with XMLHttpRequest instead of the global fetch", async () => {
    jest.replaceProperty(Platform, "OS", "android");

    await sendVoiceRecord("file:///audio.m4a", 1500);

    const [xhr] = FakeXmlHttpRequest.instances;

    expect(fetchMock).not.toHaveBeenCalled();
    expect(FakeXmlHttpRequest.instances).toHaveLength(1);
    expect(xhr.method).toBe("POST");
    expect(xhr.url).toContain("/api/voice-records");
    expect(xhr.body).toBeInstanceOf(FormData);
    expect(xhr.headers).toEqual({});
  });

  it("sends the recording duration when provided", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const appendSpy = jest.spyOn(FormData.prototype, "append");

    await sendVoiceRecord("file:///audio.m4a", 4321);

    expect(appendSpy).toHaveBeenCalledWith("duration_ms", "4321");
  });

  it("sends the period as ISO instants", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ items: [], limit: 100, offset: 0 }) });
    const start = new Date(2026, 10, 30);
    const end = new Date(2026, 11, 7);

    await getRecords({ start, end });

    const requestedUrl = new URL(fetchMock.mock.calls[0][0] as string);

    expect(requestedUrl.searchParams.get("start")).toBe(start.toISOString());
    expect(requestedUrl.searchParams.get("end")).toBe(end.toISOString());
    expect(requestedUrl.searchParams.get("limit")).toBe("100");
  });

  it("requests the summary for the period", async () => {
    const summary = {
      start: "2026-11-30T03:00:00.000Z",
      end: "2026-12-07T03:00:00.000Z",
      expense_total: "200.00",
      income_total: "50.00",
      balance: "-150.00",
      expense_by_category: [],
    };
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => summary });
    const start = new Date(2026, 10, 30);
    const end = new Date(2026, 11, 7);

    const result = await getSummary(start, end);

    const requestedUrl = new URL(fetchMock.mock.calls[0][0] as string);

    expect(requestedUrl.pathname).toBe("/api/financial-records/summary");
    expect(requestedUrl.searchParams.get("start")).toBe(start.toISOString());
    expect(requestedUrl.searchParams.get("end")).toBe(end.toISOString());
    expect(result).toEqual(summary);
  });

  it("requests the categories", async () => {
    const responseBody = { items: [{ code: "food", label: "Alimentação", type: "expense" }] };
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => responseBody });

    const result = await getCategories();

    expect(fetchMock.mock.calls[0][0]).toContain("/api/categories");
    expect(result).toEqual(responseBody);
  });

  it("updates a record with PATCH and a JSON body", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => savedRecord });
    const changes = {
      item: "café expresso",
      type: "expense" as const,
      category: "food",
      quantity: "3.000",
      unit_price: "6.00",
      created_at: "2026-05-16T12:00:00",
    };

    await updateRecord("record-1", changes);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toContain("/api/financial-records/record-1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual(changes);
  });

  it("deletes a record and resolves undefined on 204", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 204,
      json: async () => {
        throw new Error("No body");
      },
    });

    const result = await deleteRecord("record-1");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toContain("/api/financial-records/record-1");
    expect(init.method).toBe("DELETE");
    expect(result).toBeUndefined();
  });
});
