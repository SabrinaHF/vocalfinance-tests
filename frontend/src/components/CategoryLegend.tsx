import { StyleSheet, Text, View } from "react-native";
import { getCategoryStyle } from "../constants/categoryStyles";
import { colors } from "../constants/colors";
import type { CategoryTotal } from "../types/FinancialRecord";
import { formatCurrency } from "../utils/formatCurrency";

type CategoryLegendProps = {
  items: CategoryTotal[];
};

export default function CategoryLegend({ items }: CategoryLegendProps) {
  const total = items.reduce((sum, item) => sum + Number(item.total), 0);

  return (
    <View style={styles.container}>
      {items.map((item) => {
        const categoryStyle = getCategoryStyle(item.category);
        const percentage = total > 0 ? (Number(item.total) / total) * 100 : 0;

        return (
          <View key={item.category} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: categoryStyle.color }]} />
            <Text style={styles.label} numberOfLines={1}>
              {item.category_label}
            </Text>
            <Text style={styles.value}>{formatCurrency(item.total)}</Text>
            <Text style={styles.percentage}>{percentage.toFixed(1).replace(".", ",")}%</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  label: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
  },
  value: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  percentage: {
    width: 48,
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "right",
  },
});
