import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import CategoryLegend from "../components/CategoryLegend";
import EditRecordModal from "../components/EditRecordModal";
import EmptyState from "../components/EmptyState";
import PeriodSelector from "../components/PeriodSelector";
import PeriodSummary from "../components/PeriodSummary";
import PieChart from "../components/PieChart";
import RecordCard from "../components/RecordCard";
import { getCategoryStyle } from "../constants/categoryStyles";
import { colors } from "../constants/colors";
import { getCategories, getRecords, getSummary } from "../services/recordService";
import { ApiError } from "../types/ApiError";
import type {
  Category,
  FinancialRecord,
  FinancialSummary,
} from "../types/FinancialRecord";
import { getPeriodRange, shiftPeriod, type PeriodKind } from "../utils/period";

export default function HistoryScreen() {
  const [periodKind, setPeriodKind] = useState<PeriodKind>("month");
  const [reference, setReference] = useState(() => new Date());
  const [records, setRecords] = useState<FinancialRecord[]>([]);
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingRecord, setEditingRecord] = useState<FinancialRecord | null>(null);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (query: string, isRefresh = false) => {
      const { start, end } = getPeriodRange(periodKind, reference);

      if (isRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      setError(null);

      try {
        const [recordsResponse, summaryResponse] = await Promise.all([
          getRecords({ q: query, limit: 100, offset: 0, start, end }),
          getSummary(start, end),
        ]);

        setRecords(recordsResponse.items);
        setSummary(summaryResponse);
      } catch (loadError) {
        setError(loadError instanceof ApiError ? loadError.message : "Sem conexão com o servidor");
      } finally {
        if (isRefresh) {
          setIsRefreshing(false);
        } else {
          setIsLoading(false);
        }
      }
    },
    [periodKind, reference],
  );

  useFocusEffect(
    useCallback(() => {
      loadData(appliedSearch);
    }, [appliedSearch, loadData]),
  );

  useEffect(() => {
    getCategories()
      .then((response) => setCategories(response.items))
      .catch(() => undefined);
  }, []);

  const handleKindChange = (kind: PeriodKind) => {
    setPeriodKind(kind);
  };

  const handleShift = (delta: number) => {
    setReference((current) => shiftPeriod(periodKind, current, delta));
  };

  const handleSearch = () => {
    if (isLoading) {
      return;
    }

    const nextSearch = search.trim();

    if (nextSearch === appliedSearch) {
      loadData(nextSearch);
    } else {
      setAppliedSearch(nextSearch);
    }
  };

  const expenseCategories = summary?.expense_by_category ?? [];
  const pieSlices = expenseCategories.map((item) => ({
    key: item.category,
    value: Number(item.total),
    color: getCategoryStyle(item.category).color,
  }));

  const listHeader = (
    <View style={styles.header}>
      <Text style={styles.title}>Histórico</Text>

      <PeriodSelector
        kind={periodKind}
        reference={reference}
        onChange={handleKindChange}
        onShift={handleShift}
      />

      <PeriodSummary summary={summary} />

      {summary ? (
        expenseCategories.length > 0 ? (
          <View style={styles.chartCard}>
            <PieChart slices={pieSlices} />
            <CategoryLegend items={expenseCategories} />
          </View>
        ) : (
          <EmptyState icon="pie-chart-outline" title="Sem gastos neste período" />
        )
      ) : null}

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar gasto"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={handleSearch}
          returnKeyType="search"
        />
      </View>

      <Text style={styles.sectionTitle}>Mais recentes</Text>
    </View>
  );

  const listEmpty = isLoading ? (
    <View style={styles.stateBlock}>
      <ActivityIndicator color={colors.accent} />
    </View>
  ) : error ? (
    <View style={styles.stateBlock}>
      <Text style={styles.errorMessage}>{error}</Text>
      <Pressable
        style={styles.retryButton}
        onPress={() => loadData(appliedSearch)}
        accessibilityRole="button"
      >
        <Text style={styles.retryLabel}>Tentar novamente</Text>
      </Pressable>
    </View>
  ) : (
    <EmptyState
      icon="time-outline"
      title={appliedSearch ? "Nenhum registro encontrado" : "Nenhum registro ainda"}
      description={
        appliedSearch
          ? "Tente buscar por outro termo."
          : "Os gastos registrados aparecem aqui."
      }
    />
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <FlatList
        data={records}
        keyExtractor={(record) => record.id}
        renderItem={({ item }) => (
          <RecordCard record={item} onPress={() => setEditingRecord(item)} />
        )}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={styles.listContent}
        refreshing={isRefreshing}
        onRefresh={() => loadData(appliedSearch, true)}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      {editingRecord ? (
        <EditRecordModal
          record={editingRecord}
          categories={categories}
          visible
          onClose={() => setEditingRecord(null)}
          onSaved={() => {
            setEditingRecord(null);
            loadData(appliedSearch);
          }}
          onDeleted={() => {
            setEditingRecord(null);
            loadData(appliedSearch);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 24,
  },
  header: {
    gap: 16,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "700",
  },
  chartCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.card,
    padding: 16,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    padding: 0,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "500",
  },
  stateBlock: {
    alignItems: "center",
    gap: 12,
    paddingVertical: 24,
  },
  errorMessage: {
    color: colors.danger,
    fontSize: 14,
    textAlign: "center",
  },
  retryButton: {
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  retryLabel: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "600",
  },
});
