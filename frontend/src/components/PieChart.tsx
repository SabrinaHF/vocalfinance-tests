import Svg, { Circle, Path } from "react-native-svg";

export type PieSlice = {
  key: string;
  value: number;
  color: string;
};

type PieChartProps = {
  slices: PieSlice[];
  size?: number;
};

function polarPoint(center: number, radius: number, angleDegrees: number) {
  const radians = ((angleDegrees - 90) * Math.PI) / 180;

  return {
    x: center + radius * Math.cos(radians),
    y: center + radius * Math.sin(radians),
  };
}

function arcPath(center: number, radius: number, startAngle: number, endAngle: number): string {
  const start = polarPoint(center, radius, startAngle);
  const end = polarPoint(center, radius, endAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;

  return `M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x} ${end.y} Z`;
}

export default function PieChart({ slices, size = 180 }: PieChartProps) {
  const visibleSlices = slices.filter((slice) => slice.value > 0);
  const total = visibleSlices.reduce((sum, slice) => sum + slice.value, 0);

  if (total <= 0) {
    return null;
  }

  const center = size / 2;
  const radius = center;

  if (visibleSlices.length === 1) {
    return (
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        testID="pie-chart"
        accessibilityLabel="Gastos por categoria"
      >
        <Circle
          testID="pie-circle"
          cx={center}
          cy={center}
          r={radius}
          fill={visibleSlices[0].color}
        />
      </Svg>
    );
  }

  const slicesWithPaths = visibleSlices.map((slice, index) => {
    const previousTotal = visibleSlices
      .slice(0, index)
      .reduce((sum, item) => sum + item.value, 0);
    const startAngle = (previousTotal / total) * 360;
    const endAngle = ((previousTotal + slice.value) / total) * 360;

    return { slice, path: arcPath(center, radius, startAngle, endAngle) };
  });

  const paths = slicesWithPaths.map(({ slice, path }) => (
    <Path key={slice.key} testID="pie-slice" d={path} fill={slice.color} />
  ));

  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      testID="pie-chart"
      accessibilityLabel="Gastos por categoria"
    >
      {paths}
    </Svg>
  );
}
