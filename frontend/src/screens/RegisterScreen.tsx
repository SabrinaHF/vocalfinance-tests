import Ionicons from "@expo/vector-icons/Ionicons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../constants/colors";
import { useAuth } from "../contexts/AuthContext";
import { NETWORK_ERROR_MESSAGE } from "../services/api";
import { ApiError } from "../types/ApiError";
import type { RootStackParamList } from "../types/navigation";

const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/;

type RegisterScreenProps = NativeStackScreenProps<RootStackParamList, "Register">;

export default function RegisterScreen({ navigation }: RegisterScreenProps) {
  const { signUp } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (isSubmitting) {
      return;
    }

    const normalizedUsername = username.trim().toLowerCase();

    if (!USERNAME_PATTERN.test(normalizedUsername)) {
      setError("Use de 3 a 30 letras minúsculas, números, _ ou .");
      return;
    }

    if (password.length < 6 || password.length > 128) {
      setError("A senha precisa ter de 6 a 128 caracteres.");
      return;
    }

    if (password !== confirmation) {
      setError("As senhas não conferem.");
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      await signUp(normalizedUsername, password);
    } catch (submitError) {
      setError(submitError instanceof ApiError ? submitError.message : NETWORK_ERROR_MESSAGE);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}>
              <Ionicons name="mic" size={32} color={colors.accent} />
            </View>
            <Text style={styles.title}>Criar conta</Text>
            <Text style={styles.subtitle}>Escolha um usuário e uma senha para começar</Text>
          </View>

          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={styles.label}>Usuário</Text>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="seu_usuario"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Usuário"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Senha</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="De 6 a 128 caracteres"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Senha"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Confirmar senha</Text>
              <TextInput
                style={styles.input}
                value={confirmation}
                onChangeText={setConfirmation}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Repita a senha"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Confirmar senha"
                onSubmitEditing={handleSubmit}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
              accessibilityRole="button"
              accessibilityLabel="Criar conta"
              accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }}
            >
              {isSubmitting ? (
                <ActivityIndicator testID="register-spinner" color={colors.text} />
              ) : (
                <Text style={styles.submitLabel}>Criar conta</Text>
              )}
            </Pressable>
          </View>

          <Pressable
            style={styles.switchLink}
            onPress={() => navigation.navigate("Login")}
            accessibilityRole="button"
            accessibilityLabel="Voltar para o login"
          >
            <Text style={styles.switchText}>
              Já tenho conta? <Text style={styles.switchTextAccent}>Entrar</Text>
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    gap: 28,
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  brand: {
    alignItems: "center",
    gap: 8,
  },
  brandIcon: {
    alignItems: "center",
    justifyContent: "center",
    width: 64,
    height: 64,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
  },
  form: {
    gap: 16,
  },
  field: {
    gap: 6,
  },
  label: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "500",
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  error: {
    color: colors.danger,
    fontSize: 14,
  },
  submitButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  switchLink: {
    alignItems: "center",
  },
  switchText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  switchTextAccent: {
    color: colors.accent,
    fontWeight: "600",
  },
});
