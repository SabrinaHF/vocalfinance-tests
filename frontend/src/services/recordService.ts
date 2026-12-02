import { Platform } from "react-native";
import type {
  CategoryList,
  FinancialRecord,
  FinancialRecordList,
  FinancialRecordUpdate,
  FinancialSummary,
  VoiceRecordResponse,
} from "../types/FinancialRecord";
import { request, requestJson, uploadFormData } from "./api";

type GetRecordsParams = {
  q?: string;
  limit?: number;
  offset?: number;
  start?: Date;
  end?: Date;
};

type NativeAudioFile = {
  uri: string;
  name: string;
  type: string;
};

export function getRecords({
  q,
  limit = 100,
  offset = 0,
  start,
  end,
}: GetRecordsParams = {}): Promise<FinancialRecordList> {
  const params = new URLSearchParams();

  if (q) {
    params.set("q", q);
  }

  params.set("limit", String(limit));
  params.set("offset", String(offset));

  if (start) {
    params.set("start", start.toISOString());
  }

  if (end) {
    params.set("end", end.toISOString());
  }

  return request<FinancialRecordList>(`/api/financial-records?${params.toString()}`);
}

export function getSummary(start: Date, end: Date): Promise<FinancialSummary> {
  const params = new URLSearchParams({
    start: start.toISOString(),
    end: end.toISOString(),
  });

  return request<FinancialSummary>(`/api/financial-records/summary?${params.toString()}`);
}

export function getCategories(): Promise<CategoryList> {
  return request<CategoryList>("/api/categories");
}

export function updateRecord(
  id: string,
  payload: FinancialRecordUpdate,
): Promise<FinancialRecord> {
  return requestJson<FinancialRecord>(`/api/financial-records/${id}`, "PATCH", payload);
}

export function deleteRecord(id: string): Promise<void> {
  return request<void>(`/api/financial-records/${id}`, { method: "DELETE" });
}

export async function sendVoiceRecord(
  uri: string,
  durationMs?: number,
): Promise<VoiceRecordResponse> {
  const formData = new FormData();

  if (Platform.OS === "web") {
    const response = await fetch(uri);
    const blob = await response.blob();

    formData.append("file", blob, "audio.webm");
  } else {
    const audioFile: NativeAudioFile = { uri, name: "audio.m4a", type: "audio/m4a" };

    formData.append("file", audioFile as unknown as Blob);
  }

  if (durationMs !== undefined) {
    formData.append("duration_ms", String(Math.round(durationMs)));
  }

  if (Platform.OS === "web") {
    return request<VoiceRecordResponse>("/api/voice-records", {
      method: "POST",
      body: formData,
    });
  }

  return uploadFormData<VoiceRecordResponse>("/api/voice-records", formData);
}
