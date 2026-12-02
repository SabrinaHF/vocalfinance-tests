import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { getCategories, getRecords, getSummary } from "../services/recordService";
import type { FinancialRecord, FinancialSummary } from "../types/FinancialRecord";
import { getPeriodRange } from "../utils/period";
import HistoryScreen from "./HistoryScreen";

jest.mock("@expo/vector-icons/Ionicons", () =>
  function MockIonicons() {
    return null;
  },
);

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void) => {
    const { useEffect } = jest.requireActual("react");
    useEffect(callback, [callback]);
  },
}));

jest.mock("../services/recordService", () => ({
  getRecords: jest.fn(),
  getSummary: jest.fn(),
  getCategories: jest.fn(),
  updateRecord: jest.fn(),
  deleteRecord: jest.fn(),
}));

const mockedGetRecords = getRecords as jest.Mock;
const mockedGetSummary = getSummary as jest.Mock;
const mockedGetCategories = getCategories as jest.Mock;

const emptySummary: FinancialSummary = {
  start: "2026-12-01T00:00:00.000Z",
  end: "2027-01-01T00:00:00.000Z",
  expense_total: "0.00",
  income_total: "0.00",
  balance: "0.00",
  expense_by_category: [],
};

describe("HistoryScreen", () => {
  beforeEach(() => {
    mockedGetRecords.mockReset().mockResolvedValue({ items: [], limit: 100, offset: 0 });
    mockedGetSummary.mockReset().mockResolvedValue(emptySummary);
    mockedGetCategories.mockReset().mockResolvedValue({ items: [] });
  });

  it("loads records and summary for the same period", async () => {
    await render(<HistoryScreen />);

    await waitFor(() => expect(mockedGetSummary).toHaveBeenCalledTimes(1));

    const recordParams = mockedGetRecords.mock.calls[0][0];
    const [summaryStart, summaryEnd] = mockedGetSummary.mock.calls[0];

    expect(recordParams.start).toEqual(summaryStart);
    expect(recordParams.end).toEqual(summaryEnd);
    expect(await screen.findByText("Sem gastos neste período")).toBeTruthy();
  });

  it("keeps the search input mounted while typing", async () => {
    await render(<HistoryScreen />);
    await screen.findByText("Sem gastos neste período");

    const input = screen.getByPlaceholderText("Buscar gasto");

    await fireEvent.changeText(input, "café");

    expect(screen.getByPlaceholderText("Buscar gasto")).toBe(input);
  });

  it("reloads when the period changes", async () => {
    await render(<HistoryScreen />);
    await waitFor(() => expect(mockedGetSummary).toHaveBeenCalledTimes(1));

    await fireEvent.press(screen.getByLabelText("Período Semana"));

    await waitFor(() => expect(mockedGetSummary).toHaveBeenCalledTimes(2));

    const [start, end] = mockedGetSummary.mock.calls[1] as [Date, Date];
    const expected = getPeriodRange("week", new Date());

    expect(start).toEqual(expected.start);
    expect(end).toEqual(expected.end);
  });

  it("opens the edit modal when a record is pressed", async () => {
    const record: FinancialRecord = {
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
    mockedGetRecords.mockResolvedValue({ items: [record], limit: 100, offset: 0 });
    await render(<HistoryScreen />);

    await screen.findByText("Café");
    await fireEvent.press(screen.getByLabelText("Editar Café"));

    expect(screen.getByText("Editar registro")).toBeTruthy();
  });
});
