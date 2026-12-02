import { StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/colors";
import type { FinancialSummary } from "../types/FinancialRecord";
import { formatCurrency } from "../utils/formatCurrency";

type PeriodSummaryProps = {
  summary: FinancialSummary | null;
};

export default function PeriodSummary({ summary }: PeriodSummaryProps) {
  const expenseTotal = summary?.expense_total ?? "0.00";
  const incomeTotal = summary?.income_total ?? "0.00";
  const balance = summary?.balance ?? "0.00";
  const isPositiveBalance = Number(balance) >= 0;

  return (
    <View style={styles.card}>
      <View style={styles.column}>
        <Text style={styles.label}>Gastos</Text>
        <Text style={[styles.value, styles.expense]}>{formatCurrency(expenseTotal)}</Text>
      </View>
      <View style={styles.column}>
        <Text style={styles.label}>Receitas</Text>
        <Text style={[styles.value, styles.income]}>{formatCurrency(incomeTotal)}</Text>
      </View>
      <View style={styles.column}>
        <Text style={styles.label}>Saldo</Text>
        <Text style={[styles.value, isPositiveBalance ? styles.income : styles.expense]}>
          {formatCurrency(balance)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.card,
    padding: 16,
  },
  column: {
    flex: 1,
    gap: 4,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
  },
  value: {
    fontSize: 16,
    fontWeight: "700",
  },
  expense: {
    color: colors.text,
  },
  income: {
    color: colors.success,
  },
});
