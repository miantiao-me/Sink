import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import {
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Eye,
  EyeOff,
  ScanLine,
} from "lucide-react-native";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  BklitButton,
  BklitCard,
  Hairline,
  MONO_FONT,
  useToast,
} from "@/components/ui";
import { normalizeServerURL, parseConnectQRPayload } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useSession } from "@/lib/session/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";
import { QRScannerModal } from "./qr-scanner-modal";

type ConnectState =
  | { status: "idle"; error: string | null }
  | { status: "verifying" };

interface ConnectFormProps {
  mode: "initial" | "add" | "edit";
  editInstanceId?: string;
  initialServer?: string;
  initialToken?: string;
  initialLabel?: string;
  initialCfAccessClientId?: string;
  initialCfAccessClientSecret?: string;
  onConnected: () => void;
}

export function ConnectForm({
  mode,
  editInstanceId,
  initialServer = "",
  initialToken = "",
  initialLabel = "",
  initialCfAccessClientId = "",
  initialCfAccessClientSecret = "",
  onConnected,
}: ConnectFormProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();
  const { connect } = useSession();
  const toast = useToast();
  const sideBySideInitial = mode === "initial" && layout.isRegularWidth;

  const [serverText, setServerText] = useState(initialServer);
  const [tokenText, setTokenText] = useState(initialToken);
  const [labelText, setLabelText] = useState(initialLabel);
  const [cfIdText, setCfIdText] = useState(initialCfAccessClientId);
  const [cfSecretText, setCfSecretText] = useState(initialCfAccessClientSecret);
  const [accessOpen, setAccessOpen] = useState(
    Boolean(initialCfAccessClientId || initialCfAccessClientSecret)
  );
  const [showToken, setShowToken] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [state, setState] = useState<ConnectState>({
    status: "idle",
    error: null,
  });

  useEffect(() => {
    setServerText(initialServer);
    setTokenText(initialToken);
    setCfIdText(initialCfAccessClientId);
    setCfSecretText(initialCfAccessClientSecret);
  }, [
    initialServer,
    initialToken,
    initialCfAccessClientId,
    initialCfAccessClientSecret,
  ]);

  const tokenRef = useRef<ComponentRef<typeof TextInput>>(null);

  const error = state.status === "idle" ? state.error : null;
  const clearError = () => {
    if (error) setState({ status: "idle", error: null });
  };

  const changeServer = (server: string, token?: string) => {
    if (serverText && normalizeServerURL(server) !== normalizeServerURL(serverText)) {
      setTokenText("");
      setCfIdText("");
      setCfSecretText("");
    }
    setServerText(server);
    if (token !== undefined) setTokenText(token);
    clearError();
  };

  const hasId = Boolean(cfIdText.trim());
  const hasSecret = Boolean(cfSecretText.trim());
  const canSubmit =
    state.status === "idle" &&
    Boolean(serverText.trim()) &&
    Boolean(tokenText.trim() || hasId || hasSecret);

  const submit = async (scanned?: { serverURL: string; token: string }) => {
    if (state.status === "verifying" || (!scanned && !canSubmit)) return;
    const rawServer = scanned?.serverURL ?? serverText;
    const rawToken = scanned?.token ?? tokenText;
    const sameServer =
      !scanned || normalizeServerURL(rawServer) === normalizeServerURL(serverText);
    if (scanned) changeServer(rawServer, rawToken);
    if (sameServer && hasId !== hasSecret) {
      setState({ status: "idle", error: t("connect.cf_access_pair_error") });
      return;
    }

    setState({ status: "verifying" });
    try {
      await connect(rawServer, rawToken, {
        instanceId: editInstanceId,
        label: labelText,
        cfAccessClientId: sameServer ? cfIdText : undefined,
        cfAccessClientSecret: sameServer ? cfSecretText : undefined,
      });
      onConnected();
    } catch (err) {
      setState({
        status: "idle",
        error:
          err instanceof Error ? err.message : t("connect.verify_failed"),
      });
    }
  };

  const handlePasteConfig = async () => {
    const raw = (await Clipboard.getStringAsync()).trim();
    if (!raw) {
      toast.show(t("connect.clipboard_empty"), "error");
      return;
    }
    const parsed = parseConnectQRPayload(raw);
    if (parsed) {
      changeServer(parsed.serverURL, parsed.token);
      toast.show(t("connect.clipboard_filled"));
      return;
    }
    if (!serverText.trim() && /^https?:\/\//i.test(raw)) {
      setServerText(raw);
      clearError();
      toast.show(t("connect.clipboard_url_pasted"));
      return;
    }
    setTokenText(raw);
    clearError();
    toast.show(t("connect.clipboard_token_pasted"));
  };

  const heroBlock =
    mode === "initial" ? (
      <View style={styles.hero}>
        <View style={[styles.iconFrame, { borderColor: colors.border }]}>
          <Image
            contentFit="cover"
            source={require("@/assets/images/sink-icon.png")}
            style={styles.appIcon}
          />
        </View>
        <Text style={[styles.title, { color: colors.fg }]}>Sink</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          {t("connect.subtitle")}
        </Text>
      </View>
    ) : mode === "edit" ? (
      <Text style={[styles.modalIntro, { color: colors.muted }]}>
        {t("connect.edit_intro")}
      </Text>
    ) : (
      <Text style={[styles.modalIntro, { color: colors.muted }]}>
        {t("connect.add_intro")}
      </Text>
    );

  const quickImportBlock = (
    <View style={styles.quickImportRow}>
      <Pressable
        onPress={() => setScannerOpen(true)}
        style={({ pressed }) => [
          styles.importPill,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <ScanLine color={colors.fg} size={15} strokeWidth={2} />
        <Text style={[styles.importLabel, { color: colors.fg }]}>
          {t("connect.scan_qr")}
        </Text>
      </Pressable>

      <Pressable
        onPress={handlePasteConfig}
        style={({ pressed }) => [
          styles.importPill,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <ClipboardPaste color={colors.fg} size={15} strokeWidth={2} />
        <Text style={[styles.importLabel, { color: colors.fg }]}>
          {t("common.paste")}
        </Text>
      </Pressable>
    </View>
  );

  const formCardBlock = (
    <>
      <BklitCard dangerBorder={Boolean(error)}>
        <View style={styles.stackedField}>
          <Text style={[styles.fieldLabel, { color: colors.muted }]}>
            {t("connect.instance_url")}
          </Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="url"
            autoCorrect={false}
            keyboardType="url"
            onChangeText={changeServer}
            onSubmitEditing={() => tokenRef.current?.focus()}
            placeholder="https://sink.cool"
            placeholderTextColor={colors.subtle}
            returnKeyType="next"
            style={[styles.input, { color: colors.fg }]}
            value={serverText}
          />
        </View>

        <Hairline insetLeft={BKLIT_SPACING.cardPad} />

        <View style={styles.stackedField}>
          <Text style={[styles.fieldLabel, { color: colors.muted }]}>
            {t("connect.site_token")}
          </Text>
          <View style={styles.tokenWrap}>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(val) => {
                setTokenText(val);
                clearError();
              }}
              onSubmitEditing={() => submit()}
              placeholder="SINK_SITE_TOKEN"
              placeholderTextColor={colors.subtle}
              ref={tokenRef}
              returnKeyType="go"
              secureTextEntry={!showToken}
              style={[styles.input, styles.tokenInput, { color: colors.fg }]}
              value={tokenText}
            />
            <Pressable
              accessibilityLabel={
                showToken ? t("connect.hide_token") : t("connect.show_token")
              }
              hitSlop={8}
              onPress={() => setShowToken((v) => !v)}
              style={styles.eyeButton}
            >
              {showToken ? (
                <EyeOff color={colors.muted} size={18} strokeWidth={1.8} />
              ) : (
                <Eye color={colors.muted} size={18} strokeWidth={1.8} />
              )}
            </Pressable>
          </View>
        </View>
        <Hairline insetLeft={BKLIT_SPACING.cardPad} />

        <View style={styles.stackedField}>
          <Text style={[styles.fieldLabel, { color: colors.muted }]}>
            {t("connect.label")}
          </Text>
          <TextInput
            autoCapitalize="words"
            autoCorrect={false}
            onChangeText={(val) => {
              setLabelText(val);
              clearError();
            }}
            placeholder={t("connect.label_placeholder")}
            placeholderTextColor={colors.subtle}
            returnKeyType="done"
            style={[styles.plainInput, { color: colors.fg }]}
            value={labelText}
          />
        </View>

        <Hairline insetLeft={BKLIT_SPACING.cardPad} />

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: accessOpen }}
          onPress={() => setAccessOpen((v) => !v)}
          style={styles.accessHeader}
        >
          <Text style={[styles.fieldLabel, { color: colors.muted }]}>
            {t("connect.cf_access_title")}
          </Text>
          {accessOpen ? (
            <ChevronDown color={colors.muted} size={16} strokeWidth={2} />
          ) : (
            <ChevronRight color={colors.muted} size={16} strokeWidth={2} />
          )}
        </Pressable>

        {accessOpen ? (
          <>
            <View style={styles.stackedField}>
              <Text style={[styles.helperText, { color: colors.muted }]}>
                {t("connect.cf_access_hint")}
              </Text>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                CF-Access-Client-Id
              </Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(val) => {
                  setCfIdText(val);
                  clearError();
                }}
                placeholder="xxxxxxxx.access"
                placeholderTextColor={colors.subtle}
                style={[styles.input, { color: colors.fg }]}
                value={cfIdText}
              />
            </View>
            <Hairline insetLeft={BKLIT_SPACING.cardPad} />
            <View style={styles.stackedField}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                CF-Access-Client-Secret
              </Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(val) => {
                  setCfSecretText(val);
                  clearError();
                }}
                placeholder={t("connect.cf_access_client_secret_placeholder")}
                placeholderTextColor={colors.subtle}
                secureTextEntry={!showToken}
                style={[styles.input, { color: colors.fg }]}
                value={cfSecretText}
              />
            </View>
          </>
        ) : null}
      </BklitCard>

      <View style={styles.footerNotes}>
        {error ? (
          <Text style={[styles.errorText, { color: colors.negative }]}>
            {error}
          </Text>
        ) : null}
        <Text style={[styles.helperText, { color: colors.muted }]}>
          {t("connect.helper_token")}
        </Text>
      </View>
    </>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          mode !== "initial" && styles.scrollContentModal,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
            paddingTop:
              mode === "initial" && Platform.OS === "android"
                ? Math.max(16, layout.insets.top + 12)
                : mode !== "initial"
                  ? 12
                  : 16,
            paddingBottom:
              sideBySideInitial && Platform.OS === "android"
                ? Math.max(24, layout.insets.bottom + 16)
                : 24,
          },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {sideBySideInitial ? (
          <View style={[styles.splitRow, { gap: layout.foldGap }]}>
            <View style={styles.splitCol}>
              {heroBlock}
              {quickImportBlock}
            </View>
            <View style={styles.splitCol}>
              {formCardBlock}
              <View style={styles.splitSubmit}>
                <BklitButton
                  disabled={!canSubmit}
                  fullWidth
                  label={t("connect.submit")}
                  loading={state.status === "verifying"}
                  onPress={() => submit()}
                  size="lg"
                />
              </View>
            </View>
          </View>
        ) : (
          <>
            {heroBlock}
            {quickImportBlock}
            {formCardBlock}
          </>
        )}
      </ScrollView>

      {!sideBySideInitial ? (
        <View
          style={[
            styles.bottomBar,
            {
              paddingLeft: layout.paddingLeft,
              paddingRight: layout.paddingRight,
              paddingBottom: Math.max(14, layout.insets.bottom + 10),
            },
          ]}
        >
          <BklitButton
            disabled={!canSubmit}
            fullWidth
            label={
              mode === "edit"
                ? t("common.save")
                : mode === "add"
                  ? t("connect.submit_add")
                  : t("connect.submit")
            }
            loading={state.status === "verifying"}
            onPress={() => submit()}
            size="lg"
          />
        </View>
      ) : null}

      <QRScannerModal
        onClose={() => setScannerOpen(false)}
        onInvalidQR={() => toast.show(t("connect.invalid_qr_toast"), "error")}
        onScanned={submit}
        visible={scannerOpen}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingBottom: 24,
  },
  scrollContentModal: {
    justifyContent: "flex-start",
    paddingTop: 12,
  },
  splitRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  splitCol: {
    flex: 1,
    justifyContent: "center",
  },
  splitSubmit: {
    marginTop: 14,
  },
  hero: {
    alignItems: "center",
    marginBottom: 24,
    gap: 6,
  },
  iconFrame: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    marginBottom: 6,
  },
  appIcon: { width: "100%", height: "100%" },
  title: {
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 15,
    letterSpacing: -0.1,
  },
  modalIntro: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  quickImportRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  importPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  importLabel: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
  stackedField: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  input: {
    fontSize: 15,
    fontFamily: MONO_FONT,
    paddingVertical: 4,
  },
  plainInput: {
    fontSize: 15,
    paddingVertical: 4,
  },
  accessHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 13,
    minHeight: 46,
  },
  tokenWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tokenInput: { flex: 1 },
  eyeButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  footerNotes: {
    marginTop: 10,
    paddingHorizontal: 4,
    gap: 6,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
  },
  bottomBar: {
    paddingTop: 8,
  },
});
