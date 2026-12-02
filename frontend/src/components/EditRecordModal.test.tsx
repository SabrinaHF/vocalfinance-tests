import { fireEvent, render, screen } from "@testing-library/react-native";
import { deleteRecord, updateRecord } from "../services/recordService";
import { ApiError } from "../types/ApiError";
import type { Category, FinancialRecord } from "../types/FinancialRecord";
import EditRecordModal from "./EditRecordModal";

jest.mock("@expo/vector-icons/Ionicons", () =>
  function MockIonicons() {
    return null;
  },
);

jest.mock("../services/recordService", () => ({
  updateRecord: jest.fn(),
  deleteRecord: jest.fn(),
}));

const mockedUpdateRecord = updateRecord as jest.Mock;
const mockedDeleteRecord = deleteRecord as jest.Mock;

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

const categories: Category[] = [
  { code: "food", label: "Alimentação", type: "expense" },
  { code: "transport", label: "Transporte", type: "expense" },
  { code: "other_expense", label: "Outras despesas", type: "expense" },
  { code: "salary", label: "Salário", type: "income" },
  { code: "other_income", label: "Outras receitas", type: "income" },
];

const onSaved = jest.fn();
const onDeleted = jest.fn();

function renderModal() {
  return render(
    <EditRecordModal
      record={record}
      categories={categories}
      visible
      onClose={jest.fn()}
      onSaved={onSaved}
      onDeleted={onDeleted}
    />,
  );
}

describe("EditRecordModal", () => {
  beforeEach(() => {
    mockedUpdateRecord.mockReset();
    mockedDeleteRecord.mockReset();
    onSaved.mockReset();
    onDeleted.mockReset();
  });

  it("switches the type and resets the category", async () => {
    mockedUpdateRecord.mockResolvedValue({ ...record, type: "income", category: "other_income" });
    await renderModal();

    expect(screen.getByText("Alimentação")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Receita"));

    expect(screen.queryByText("Alimentação")).toBeNull();
    expect(screen.getByText("Salário")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Salvar alterações"));

    expect(mockedUpdateRecord).toHaveBeenCalledWith(
      "record-1",
      expect.objectContaining({ type: "income", category: "other_income" }),
    );
  });

  it("blocks the save with an invalid date", async () => {
    await renderModal();

    await fireEvent.changeText(screen.getByLabelText("Data"), "31/02/2026");
    await fireEvent.press(screen.getByLabelText("Salvar alterações"));

    expect(screen.getByText("Data inválida.")).toBeTruthy();
    expect(mockedUpdateRecord).not.toHaveBeenCalled();
  });

  it("sends the edited payload with dot decimals and the original date", async () => {
    mockedUpdateRecord.mockResolvedValue(record);
    await renderModal();

    await fireEvent.changeText(screen.getByLabelText("Item"), "Café expresso");
    await fireEvent.changeText(screen.getByLabelText("Quantidade"), "3");
    await fireEvent.changeText(screen.getByLabelText("Preço unitário"), "6,00");
    await fireEvent.press(screen.getByLabelText("Salvar alterações"));

    expect(mockedUpdateRecord).toHaveBeenCalledWith("record-1", {
      item: "Café expresso",
      type: "expense",
      category: "food",
      quantity: "3.000",
      unit_price: "6.00",
      created_at: record.created_at,
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("sends the new date when the date changes", async () => {
    mockedUpdateRecord.mockResolvedValue(record);
    await renderModal();

    await fireEvent.changeText(screen.getByLabelText("Data"), "01/11/2026");
    await fireEvent.press(screen.getByLabelText("Salvar alterações"));

    expect(mockedUpdateRecord).toHaveBeenCalledWith(
      "record-1",
      expect.objectContaining({
        created_at: new Date(2026, 10, 1, 12, 0, 0, 0).toISOString(),
      }),
    );
  });

  it("asks for confirmation before deleting", async () => {
    mockedDeleteRecord.mockResolvedValue(undefined);
    await renderModal();

    await fireEvent.press(screen.getByLabelText("Excluir registro"));

    expect(screen.getByText("Excluir este registro?")).toBeTruthy();
    expect(mockedDeleteRecord).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("Excluir"));

    expect(mockedDeleteRecord).toHaveBeenCalledWith("record-1");
    expect(onDeleted).toHaveBeenCalledWith("record-1");
  });

  it("shows the backend error", async () => {
    mockedUpdateRecord.mockRejectedValue(
      new ApiError("VALIDATION_ERROR", "Dados inválidos.", 422),
    );
    await renderModal();

    await fireEvent.press(screen.getByLabelText("Salvar alterações"));

    expect(await screen.findByText("Dados inválidos.")).toBeTruthy();
  });
});
