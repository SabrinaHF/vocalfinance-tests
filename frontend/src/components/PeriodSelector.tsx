import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/colors";
import { formatPeriodLabel, isCurrentOrFuturePeriod, type PeriodKind } from "../utils/period";

const PERIOD_OPTIONS: { kind: PeriodKind; label: string }[] = [
  { kind: "week", label: "Semana" },
  { kind: "month", label: "Mês" },
  { kind: "year", label: "Ano" },
];

type PeriodSelectorProps = {
  kind: PeriodKind;
  reference: Date;
  onChange: (kind: PeriodKind) => void;
  onShift: (delta: number) => void;
};

export default function PeriodSelector({
  kind,
  reference,
  onChange,
  onShift,
}: PeriodSelectorProps) {
  const isNextDisabled = isCurrentOrFuturePeriod(kind, reference, new Date());

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        {PERIOD_OPTIONS.map((option) => {
          const isSelected = option.kind === kind;

          return (
            <Pressable
              key={option.kind}
              style={[styles.tab, isSelected && styles.selectedTab]}
              onPress={() => onChange(option.kind)}
              accessibilityRole="button"
              accessibilityLabel={`Período ${option.label}`}
              accessibilityState={{ selected: isSelected }}
            >
              <Text style={[styles.tabLabel, isSelected && styles.selectedTabLabel]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.navigation}>
        <Pressable
          style={styles.arrowButton}
          onPress={() => onShift(-1)}
          accessibilityRole="button"
          accessibilityLabel="Período anterior"
        >
          <Text style={styles.arrow}>‹</Text>
        </Pressable>

        <Text style={styles.periodLabel}>{formatPeriodLabel(kind, reference)}</Text>

        <Pressable
          style={[styles.arrowButton, isNextDisabled && styles.disabledArrowButton]}
          onPress={() => onShift(1)}
          disabled={isNextDisabled}
          accessibilityRole="button"
          accessibilityLabel="Próximo período"
          accessibilityState={{ disabled: isNextDisabled }}
        >
          <Text style={[styles.arrow, isNextDisabled && styles.disabledArrow]}>›</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  tabs: {
    flexDirection: "row",
    gap: 8,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    paddingVertical: 10,
  },
  selectedTab: {
    borderColor: colors.accent,
    backgroundColor: `${colors.accent}22`,
  },
  tabLabel: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  selectedTabLabel: {
    color: colors.accent,
  },
  navigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  arrowButton: {
    alignItems: "center",
    justifyContent: "center",
    width: 40,
    height: 40,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
  },
  disabledArrowButton: {
    opacity: 0.4,
  },
  arrow: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "600",
    lineHeight: 24,
  },
  disabledArrow: {
    color: colors.textMuted,
  },
  periodLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
});
