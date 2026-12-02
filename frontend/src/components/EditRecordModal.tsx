import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getCategoryStyle } from "../constants/categoryStyles";
import { colors } from "../constants/colors";
import { deleteRecord, updateRecord } from "../services/recordService";
import { ApiError } from "../types/ApiError";
import type { Category, FinancialRecord, FinancialRecordType } from "../types/FinancialRecord";
import { formatCurrency } from "../utils/formatCurrency";
import { formatDateInput, parseDateInput, parseDecimalInput } from "../utils/recordForm";
import ConfirmDialog from "./ConfirmDialog";

const TYPE_OPTIONS: { type: FinancialRecordType; label: string }[] = [
  { type: "expense", label: "Gasto" },
  { type: "income", label: "Receita" },
];

type EditRecordModalProps = {
  record: FinancialRecord;
  categories: Category[];
  visible: boolean;
  onClose: () => void;
  onSaved: (record: FinancialRecord) => void;
  onDeleted: (id: string) => void;
};

export default function EditRecordModal({
  record,
  categories,
  visible,
  onClose,
  onSaved,
  onDeleted,
}: EditRecordModalProps) {
  const [item, setItem] = useState(record.item);
  const [type, setType] = useState<FinancialRecordType>(record.type);
  const [category, setCategory] = useState(record.category);
  const [quantity, setQuantity] = useState(record.quantity);
  const [unitPrice, setUnitPrice] = useState(record.unit_price);
  const [dateText, setDateText] = useState(() => formatDateInput(new Date(record.created_at)));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const typeCategories = categories.filter((option) => option.type === type);
  const parsedQuantity = parseDecimalInput(quantity, 3);
  const parsedUnitPrice = parseDecimalInput(unitPrice, 2);
  const previewTotal =
    parsedQuantity !== null && parsedUnitPrice !== null
      ? Number(parsedQuantity) * Number(parsedUnitPrice)
      : null;

  const handleTypeChange = (nextType: FinancialRecordType) => {
    if (nextType === type) {
      return;
    }

    setType(nextType);
    setCategory(nextType === "expense" ? "other_expense" : "other_income");
  };

  const handleSave = async () => {
    if (isSaving || isDeleting) {
      return;
    }

    const trimmedItem = item.trim();

    if (!trimmedItem) {
      setError("Informe o item.");
      return;
    }

    if (parsedQuantity === null) {
      setError("Quantidade inválida.");
      return;
    }

    if (parsedUnitPrice === null) {
      setError("Preço inválido.");
      return;
    }

    const originalDateText = formatDateInput(new Date(record.created_at));
    let createdAt = record.created_at;

    if (dateText !== originalDateText) {
      const parsedDate = parseDateInput(dateText);

      if (parsedDate === null) {
        setError("Data inválida.");
        return;
      }

      createdAt = parsedDate.toISOString();
    }

    setError(null);
    setIsSaving(true);

    try {
      const updated = await updateRecord(record.id, {
        item: trimmedItem,
        type,
        category,
        quantity: parsedQuantity,
        unit_price: parsedUnitPrice,
        created_at: createdAt,
      });

      onSaved(updated);
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.message : "Sem conexão com o servidor");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting) {
      return;
    }

    setError(null);
    setIsDeleting(true);

    try {
      await deleteRecord(record.id);
      onDeleted(record.id);
    } catch (deleteError) {
      setError(
        deleteError instanceof ApiError ? deleteError.message : "Sem conexão com o servidor",
      );
    } finally {
      setIsDeleting(false);
      setIsConfirmingDelete(false);
    }
  };

  const isBusy = isSaving || isDeleting;

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={styles.header}>
              <Text style={styles.title}>Editar registro</Text>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Fechar"
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
              <View style={styles.typeToggle}>
                {TYPE_OPTIONS.map((option) => {
                  const isSelected = option.type === type;

                  return (
                    <Pressable
                      key={option.type}
                      style={[styles.typeOption, isSelected && styles.selectedTypeOption]}
                      onPress={() => handleTypeChange(option.type)}
                      accessibilityRole="button"
                      accessibilityLabel={option.label}
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Text
                        style={[styles.typeLabel, isSelected && styles.selectedTypeLabel]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.chips}>
                {typeCategories.map((option) => {
                  const isSelected = option.code === category;

                  return (
                    <Pressable
                      key={option.code}
                      style={[styles.chip, isSelected && styles.selectedChip]}
                      onPress={() => setCategory(option.code)}
                      accessibilityRole="button"
                      accessibilityLabel={option.label}
                      accessibilityState={{ selected: isSelected }}
                    >
                      <View
                        style={[
                          styles.chipDot,
                          { backgroundColor: getCategoryStyle(option.code).color },
                        ]}
                      />
                      <Text style={[styles.chipLabel, isSelected && styles.selectedChipLabel]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Item</Text>
                <TextInput
                  style={styles.input}
                  value={item}
                  onChangeText={setItem}
                  accessibilityLabel="Item"
                />
              </View>

              <View style={styles.row}>
                <View style={styles.rowField}>
                  <Text style={styles.label}>Quantidade</Text>
                  <TextInput
                    style={styles.input}
                    value={quantity}
                    onChangeText={setQuantity}
                    keyboardType="decimal-pad"
                    accessibilityLabel="Quantidade"
                  />
                </View>
                <View style={styles.rowField}>
                  <Text style={styles.label}>Preço unitário</Text>
                  <TextInput
                    style={styles.input}
                    value={unitPrice}
                    onChangeText={setUnitPrice}
                    keyboardType="decimal-pad"
                    accessibilityLabel="Preço unitário"
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Data</Text>
                <TextInput
                  style={styles.input}
                  value={dateText}
                  onChangeText={setDateText}
                  placeholder="DD/MM/AAAA"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Data"
                />
              </View>

              {previewTotal !== null ? (
                <Text style={styles.totalPreview}>Total: {formatCurrency(previewTotal)}</Text>
              ) : null}

              {error ? <Text style={styles.error}>{error}</Text> : null}
            </ScrollView>

            <View style={styles.actions}>
              <Pressable
                style={styles.deleteButton}
                onPress={() => setIsConfirmingDelete(true)}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel="Excluir registro"
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
                <Text style={styles.deleteLabel}>Excluir</Text>
              </Pressable>

              <Pressable
                style={[styles.saveButton, isBusy && styles.busyButton]}
                onPress={handleSave}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel="Salvar alterações"
                accessibilityState={{ disabled: isBusy, busy: isSaving }}
              >
                {isSaving ? (
                  <ActivityIndicator testID="save-spinner" color={colors.text} />
                ) : (
                  <Text style={styles.saveLabel}>Salvar</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={isConfirmingDelete}
        title="Excluir este registro?"
        message="Essa ação não pode ser desfeita."
        confirmLabel="Excluir"
        icon="trash-outline"
        destructive
        isLoading={isDeleting}
        onCancel={() => setIsConfirmingDelete(false)}
        onConfirm={handleDelete}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(3, 7, 15, 0.72)",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "90%",
    gap: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    backgroundColor: colors.card,
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  form: {
    gap: 16,
  },
  typeToggle: {
    flexDirection: "row",
    gap: 8,
  },
  typeOption: {
    flex: 1,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 10,
  },
  selectedTypeOption: {
    borderColor: colors.accent,
    backgroundColor: `${colors.accent}22`,
  },
  typeLabel: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  selectedTypeLabel: {
    color: colors.accent,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    backgroundColor: colors.background,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  selectedChip: {
    borderColor: colors.accent,
    backgroundColor: `${colors.accent}22`,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  chipLabel: {
    color: colors.textMuted,
    fontSize: 12,
  },
  selectedChipLabel: {
    color: colors.text,
  },
  field: {
    gap: 6,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  rowField: {
    flex: 1,
    gap: 6,
  },
  label: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "500",
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  totalPreview: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  error: {
    color: colors.danger,
    fontSize: 14,
  },
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  deleteLabel: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "600",
  },
  saveButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  busyButton: {
    opacity: 0.7,
  },
  saveLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
});
