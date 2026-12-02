import type { VoiceDebug } from "./VoiceDebug";

export type FinancialRecordType = "income" | "expense";

export type FinancialRecord = {
  id: string;
  type: FinancialRecordType;
  category: string;
  category_label: string;
  item: string;
  quantity: string;
  unit_price: string;
  total: string;
  currency: string;
  transcript: string;
  normalized_text: string | null;
  created_at: string;
};

export type FinancialRecordList = {
  items: FinancialRecord[];
  limit: number;
  offset: number;
};

export type FinancialRecordUpdate = {
  item: string;
  type: FinancialRecordType;
  category: string;
  quantity: string;
  unit_price: string;
  created_at: string;
};

export type Category = {
  code: string;
  label: string;
  type: FinancialRecordType;
};

export type CategoryList = {
  items: Category[];
};

export type CategoryTotal = {
  category: string;
  category_label: string;
  total: string;
};

export type FinancialSummary = {
  start: string;
  end: string;
  expense_total: string;
  income_total: string;
  balance: string;
  expense_by_category: CategoryTotal[];
};

export type VoiceRecordResponse = FinancialRecord & {
  debug?: VoiceDebug;
};
