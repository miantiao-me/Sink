import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { ClipboardPaste, Eye, EyeOff, ScanLine } from "lucide-react-native";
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
import { parseConnectQRPayload } from "@/lib/formatters";
import { useSession } from "@/lib/session/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";
import { QRScannerModal } from "./qr-scanner-modal";

type ConnectState =
  | { status: "idle"; error: string | null }
  | { status: "verifying" };

interface ConnectFormProps {
  mode: "initial" | "add";
  initialServer?: string;
  initialToken?: string;
  onConnected: () => void;
}

export function ConnectForm({
  mode,
  initialServer = "",
  initialToken = "",
  onConnected,
}: ConnectFormProps) {
  const { colors } = useAppTheme();
  const layout = useAdaptiveLayout();
  const { connect } = useSession();
  const toast = useToast();
  const sideBySideInitial = mode === "initial" && layout.isRegularWidth;

  const [serverText, setServerText] = useState(initialServer);
  const [tokenText, setTokenText] = useState(initialToken);
  const [showToken, setShowToken] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [state, setState] = useState<ConnectState>({
    status: "idle",
    error: null,
  });

  useEffect(() => {
    if (initialServer) setServerText(initialServer);
  }, [initialServer]);

  useEffect(() => {
    if (initialToken) setTokenText(initialToken);
  }, [initialToken]);

  const tokenRef = useRef<ComponentRef<typeof TextInput>>(null);

  const error = state.status === "idle" ? state.error : null;
  const clearError = () => {
    if (error) setState({ status: "idle", error: null });
  };

  const canSubmit =
    state.status === "idle" &&
    serverText.trim().length > 0 &&
    tokenText.trim().length > 0;

  const submit = async (serverOverride?: string, tokenOverride?: string) => {
    const rawServer = serverOverride ?? serverText;
    const rawToken = tokenOverride ?? tokenText;
    if (!rawServer.trim() || !rawToken.trim()) return;

    setState({ status: "verifying" });
    try {
      await connect(rawServer, rawToken);
      onConnected();
    } catch (err) {
      setState({
        status: "idle",
        error:
          err instanceof Error ? err.message : "Unable to verify credentials.",
      });
    }
  };

  const handlePasteConfig = async () => {
    const raw = (await Clipboard.getStringAsync()).trim();
    if (!raw) {
      toast.show("Clipboard is empty", "error");
      return;
    }
    const parsed = parseConnectQRPayload(raw);
    if (parsed) {
      setServerText(parsed.serverURL);
      setTokenText(parsed.token);
      clearError();
      toast.show("Credentials filled from clipboard");
      return;
    }
    if (!serverText.trim() && /^https?:\/\//i.test(raw)) {
      setServerText(raw);
      clearError();
      toast.show("Instance URL pasted");
      return;
    }
    setTokenText(raw);
    clearError();
    toast.show("Site Token pasted");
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
          Connect your Sink or Slite instance
        </Text>
      </View>
    ) : (
      <Text style={[styles.modalIntro, { color: colors.muted }]}>
        Add another Sink or Slite instance and switch between them anytime.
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
        <Text style={[styles.importLabel, { color: colors.fg }]}>Scan QR</Text>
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
        <Text style={[styles.importLabel, { color: colors.fg }]}>Paste</Text>
      </Pressable>
    </View>
  );

  const formCardBlock = (
    <>
      <BklitCard dangerBorder={Boolean(error)}>
        <View style={styles.stackedField}>
          <Text style={[styles.fieldLabel, { color: colors.muted }]}>
            Instance URL
          </Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="url"
            autoCorrect={false}
            keyboardType="url"
            onChangeText={(t) => {
              setServerText(t);
              clearError();
            }}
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
            Site Token
          </Text>
          <View style={styles.tokenWrap}>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(t) => {
                setTokenText(t);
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
              accessibilityLabel={showToken ? "Hide token" : "Show token"}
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
      </BklitCard>

      <View style={styles.footerNotes}>
        {error ? (
          <Text style={[styles.errorText, { color: colors.negative }]}>
            {error}
          </Text>
        ) : null}
        <Text style={[styles.helperText, { color: colors.muted }]}>
          Your deployment&apos;s SINK_SITE_TOKEN (8+ characters). Stored
          securely on this device only.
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
          mode === "add" && styles.scrollContentModal,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
            paddingTop:
              mode === "initial" && Platform.OS === "android"
                ? Math.max(16, layout.insets.top + 12)
                : mode === "add"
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
                  label="Connect"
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
            label={mode === "add" ? "Add & Connect" : "Connect"}
            loading={state.status === "verifying"}
            onPress={() => submit()}
            size="lg"
          />
        </View>
      ) : null}

      <QRScannerModal
        onClose={() => setScannerOpen(false)}
        onInvalidQR={() =>
          toast.show(
            "Expected sink://connect?url=...&token=... or JSON QR",
            "error"
          )
        }
        onScanned={({ serverURL, token }) => {
          setServerText(serverURL);
          setTokenText(token);
          clearError();
          submit(serverURL, token);
        }}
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
