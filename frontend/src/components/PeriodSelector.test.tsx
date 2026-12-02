import { fireEvent, render, screen } from "@testing-library/react-native";
import PeriodSelector from "./PeriodSelector";

const onChange = jest.fn();
const onShift = jest.fn();

describe("PeriodSelector", () => {
  beforeEach(() => {
    onChange.mockReset();
    onShift.mockReset();
  });

  it("calls onChange when another period tab is pressed", async () => {
    await render(
      <PeriodSelector
        kind="month"
        reference={new Date()}
        onChange={onChange}
        onShift={onShift}
      />,
    );

    await fireEvent.press(screen.getByLabelText("Período Semana"));

    expect(onChange).toHaveBeenCalledWith("week");
  });

  it("disables the next arrow on the current period", async () => {
    await render(
      <PeriodSelector
        kind="month"
        reference={new Date()}
        onChange={onChange}
        onShift={onShift}
      />,
    );

    expect(screen.getByLabelText("Próximo período")).toBeDisabled();
  });

  it("shifts the period with the arrows", async () => {
    await render(
      <PeriodSelector
        kind="month"
        reference={new Date(2020, 0, 1)}
        onChange={onChange}
        onShift={onShift}
      />,
    );

    expect(screen.getByLabelText("Próximo período")).toBeEnabled();

    await fireEvent.press(screen.getByLabelText("Próximo período"));
    await fireEvent.press(screen.getByLabelText("Período anterior"));

    expect(onShift).toHaveBeenNthCalledWith(1, 1);
    expect(onShift).toHaveBeenNthCalledWith(2, -1);
  });
});
