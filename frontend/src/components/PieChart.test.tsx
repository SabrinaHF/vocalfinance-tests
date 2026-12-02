import { render, screen } from "@testing-library/react-native";
import PieChart from "./PieChart";

describe("PieChart", () => {
  it("does not render the chart without slices", async () => {
    await render(<PieChart slices={[]} />);

    expect(screen.queryByTestId("pie-chart")).toBeNull();
  });

  it("draws a full circle for a single slice", async () => {
    await render(<PieChart slices={[{ key: "food", value: 20, color: "#F7B11A" }]} />);

    expect(screen.getByTestId("pie-chart")).toBeTruthy();
    expect(screen.getByTestId("pie-circle")).toBeTruthy();
    expect(screen.queryByTestId("pie-slice")).toBeNull();
  });

  it("draws one path per slice", async () => {
    await render(
      <PieChart
        slices={[
          { key: "food", value: 20, color: "#F7B11A" },
          { key: "transport", value: 10, color: "#0955EF" },
        ]}
      />,
    );

    expect(screen.getAllByTestId("pie-slice")).toHaveLength(2);
  });
});
