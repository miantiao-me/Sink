import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  ArrowUpRight,
  ClipboardPaste,
  Dices,
  Link2,
  Lock,
  Sparkles,
  X,
} from "lucide-react-native";
import { type ComponentRef, useCallback, useEffect, useMemo, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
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
  AdvancedFields,
  type AdvancedGroup,
} from "@/components/links/advanced-fields";
import { LinkEditorSuccess } from "@/components/links/link-editor-success";
import {
  BklitCard,
  EmptyState,
  FilterPill,
  Hairline,
  MONO_FONT,
  ModalSheetContainer,
  ModalSheetHeader,
  SectionLabel,
  useToast,
} from "@/components/ui";
import {
  buildShortURL,
  displayShortURL,
  extractFirstURL,
  extractHost,
} from "@/lib/formatters";
import { useLinksStore } from "@/lib/links/provider";
import { useLinkEditor } from "@/lib/links/use-link-editor";
import { useSession } from "@/lib/session/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

export default function LinkEditorScreen() {
  return (
    <ModalSheetContainer>
      <LinkEditorContent />
    </ModalSheetContainer>
  );
}

function LinkEditorContent() {
  const { id, slug, prefillUrl, source } = useLocalSearchParams<{
    id?: string;
    slug?: string;
    prefillUrl?: string;
    source?: string;
  }>();

  const { colors, chartTheme } = useAppTheme();
  const layout = useAdaptiveLayout();
  const { serverURL, serverDisplay, instanceConfig } = useSession();
  const { tags: existingTags, knownDomains } = useLinksStore();
  const toast = useToast();
  const slugRef = useRef<ComponentRef<typeof TextInput>>(null);

  const editor = useLinkEditor({
    id,
    slug,
    prefillUrl,
    onEdited: () => router.back(),
    onToast: toast.show,
  });

  const handleDismissCreated = useCallback(() => {
    router.back();
  }, []);

  const isSaving =
    editor.phase.status === "editing" && editor.phase.busy === "saving";

  const handleClose = useCallback(() => {
    if (isSaving) return;
    if (editor.phase.status === "editing" && editor.dirty) {
      Alert.alert("Discard Changes?", "Your unsaved edits will be lost.", [
        { text: "Keep Editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => router.back(),
        },
      ]);
      return;
    }
    router.back();
  }, [editor.dirty, editor.phase.status, isSaving]);

  // Intercept Android hardware/gesture back so unsaved edits or in-flight saves aren't silently dropped.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (editor.phase.status !== "editing") return false;
      if (isSaving) return true;
      if (!editor.dirty) return false;
      handleClose();
      return true;
    });
    return () => sub.remove();
  }, [editor.dirty, editor.phase.status, handleClose, isSaving]);

  const baseHost = useMemo(
    () => (serverURL ? extractHost(serverURL).toLowerCase() : ""),
    [serverURL]
  );

  const customDomainOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of knownDomains) {
      const clean = d.trim().toLowerCase();
      if (clean && clean !== baseHost) set.add(clean);
    }
    const currentDomain = editor.fields.domain.trim().toLowerCase();
    if (currentDomain && currentDomain !== baseHost) {
      set.add(currentDomain);
    }
    return Array.from(set).sort();
  }, [baseHost, editor.fields.domain, knownDomains]);

  if (editor.phase.status === "created") {
    const created = editor.phase.link;
    return (
      <>
        <Stack.Screen options={{ gestureEnabled: true }} />
        {Platform.OS === "ios" ? (
          <>
            <Stack.Title>Link Created</Stack.Title>
            <Stack.Toolbar placement="left">
              <Stack.Toolbar.Button
                accessibilityLabel="Close"
                icon="xmark"
                onPress={handleDismissCreated}
              >
                Close
              </Stack.Toolbar.Button>
            </Stack.Toolbar>
          </>
        ) : null}
        <LinkEditorSuccess
          link={created}
          onCreateAnother={editor.resetForNew}
          shortURL={buildShortURL(serverURL, created.slug, created.domain)}
        />
      </>
    );
  }

  const { busy, error } = editor.phase;
  const saving = busy === "saving";
  const aiSlugLoading = busy === "aiSlug";
  const canSave =
    !editor.loadingExisting &&
    !editor.loadFailed &&
    editor.fields.url.trim().length > 0 &&
    busy === "idle";
  const hasPrimaryError = error?.kind === "url" || error?.kind === "slug";
  const forceOpenGroup: AdvancedGroup | null =
    error?.kind === "expiration" ||
    error?.kind === "password" ||
    error?.kind === "og" ||
    error?.kind === "redirects"
      ? error.kind
      : null;

  const suggestedTags = existingTags
    .map((t) => t.name)
    .filter((name) => !editor.fields.tags.includes(name))
    .slice(0, 8);

  const activeHostDisplay = editor.fields.domain.trim() || serverDisplay;
  const normalizedSelectedDomain = editor.fields.domain.trim().toLowerCase();
  const duplicateShortUrl = editor.duplicateLink
    ? buildShortURL(
        serverURL,
        editor.duplicateLink.slug,
        editor.duplicateLink.domain
      )
    : null;

  const handlePasteUrl = async () => {
    const raw = (await Clipboard.getStringAsync()).trim();
    const extracted = extractFirstURL(raw) ?? raw;
    if (!extracted) {
      toast.show("Clipboard is empty", "error");
      return;
    }
    editor.patchFields({ url: extracted });
    editor.clearErrorKind("url");
  };

  const editorScrollView = (
    <ScrollView
      automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingLeft: layout.paddingLeft,
          paddingRight: layout.paddingRight,
          paddingBottom: Platform.OS === "ios" ? 16 : 24,
        },
      ]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={styles.flex}
    >
          <BklitCard dangerBorder={hasPrimaryError}>
            <View style={styles.stackedField}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Destination URL
                </Text>
                {editor.fields.url.length > 0 ? (
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      editor.patchFields({ url: "" });
                      editor.clearErrorKind("url");
                    }}
                    style={[
                      styles.inlineBtn,
                      { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    <X color={colors.muted} size={12} strokeWidth={2.3} />
                    <Text
                      style={[styles.inlineBtnText, { color: colors.muted }]}
                    >
                      Clear
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    hitSlop={8}
                    onPress={handlePasteUrl}
                    style={[
                      styles.inlineBtn,
                      { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    <ClipboardPaste
                      color={colors.fg}
                      size={12}
                      strokeWidth={2.2}
                    />
                    <Text style={[styles.inlineBtnText, { color: colors.fg }]}>
                      Paste
                    </Text>
                  </Pressable>
                )}
              </View>

              <TextInput
                autoCapitalize="none"
                autoComplete="url"
                autoCorrect={false}
                keyboardType="url"
                onChangeText={(url) => {
                  editor.patchFields({ url });
                  editor.clearErrorKind("url");
                }}
                onSubmitEditing={() => {
                  if (!editor.isEditing) slugRef.current?.focus();
                }}
                placeholder="https://example.com/your-long-url"
                placeholderTextColor={colors.subtle}
                returnKeyType={editor.isEditing ? "done" : "next"}
                style={[styles.urlInput, { color: colors.fg }]}
                value={editor.fields.url}
              />

              {editor.duplicateLink && duplicateShortUrl ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const dup = editor.duplicateLink!;
                    router.push({
                      pathname: "/(tabs)/links/[id]",
                      params: { id: dup.id, slug: dup.slug },
                    });
                  }}
                  style={({ pressed }) => [
                    styles.duplicateBanner,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.duplicateText, { color: colors.muted }]}
                  >
                    Already shortened as{" "}
                    <Text style={[styles.duplicateSlug, { color: colors.fg }]}>
                      {displayShortURL(duplicateShortUrl)}
                    </Text>
                  </Text>
                  <ArrowUpRight
                    color={colors.muted}
                    size={13}
                    strokeWidth={2.2}
                  />
                </Pressable>
              ) : null}

              {instanceConfig?.previewMode ? (
                <Text style={[styles.previewHint, { color: colors.muted }]}>
                  Preview mode: newly created links expire automatically.
                </Text>
              ) : null}
            </View>

            <Hairline insetLeft={BKLIT_SPACING.cardPad} />

            <View style={styles.stackedField}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Short Link
                </Text>
                {editor.isEditing ? (
                  <View style={styles.lockedBadge}>
                    <Lock color={colors.subtle} size={11} strokeWidth={2.2} />
                    <Text style={[styles.lockedText, { color: colors.subtle }]}>
                      Slug fixed
                    </Text>
                  </View>
                ) : null}
              </View>

              <View
                style={[
                  styles.slugBox,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.slugPrefix, { color: colors.muted }]}
                >
                  {activeHostDisplay ? `${activeHostDisplay}/` : "/"}
                </Text>
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!editor.isEditing}
                  onChangeText={(slug) => {
                    editor.patchFields({ slug });
                    editor.clearErrorKind("slug");
                  }}
                  placeholder="auto-generated"
                  placeholderTextColor={colors.subtle}
                  ref={slugRef}
                  returnKeyType="done"
                  style={[
                    styles.slugInput,
                    { color: editor.isEditing ? colors.muted : colors.fg },
                  ]}
                  value={editor.fields.slug}
                />
              </View>

              {!editor.isEditing ? (
                <View style={styles.slugActionRow}>
                  <Pressable
                    accessibilityLabel="Generate random slug"
                    onPress={editor.randomizeSlug}
                    style={({ pressed }) => [
                      styles.slugActionBtn,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}
                  >
                    <Dices color={colors.fg} size={15} strokeWidth={2} />
                    <Text
                      style={[styles.slugActionLabel, { color: colors.fg }]}
                    >
                      Random
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityLabel="Suggest slug with AI"
                    disabled={busy !== "idle"}
                    onPress={editor.suggestAiSlug}
                    style={({ pressed }) => [
                      styles.slugActionBtn,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                        opacity: busy !== "idle" ? 0.5 : pressed ? 0.72 : 1,
                      },
                    ]}
                  >
                    {aiSlugLoading ? (
                      <ActivityIndicator
                        color={chartTheme.linePrimary}
                        size="small"
                      />
                    ) : (
                      <Sparkles
                        color={chartTheme.linePrimary}
                        size={15}
                        strokeWidth={2}
                      />
                    )}
                    <Text
                      style={[styles.slugActionLabel, { color: colors.fg }]}
                    >
                      AI Suggest
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {customDomainOptions.length > 0 ? (
                <ScrollView
                  contentContainerStyle={styles.domainRow}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                >
                  <FilterPill
                    active={
                      !normalizedSelectedDomain ||
                      normalizedSelectedDomain === baseHost
                    }
                    label={serverDisplay || "Default"}
                    mono
                    onPress={() => editor.patchFields({ domain: "" })}
                  />
                  {customDomainOptions.map((dom) => (
                    <FilterPill
                      active={normalizedSelectedDomain === dom}
                      key={dom}
                      label={dom}
                      mono
                      onPress={() => editor.patchFields({ domain: dom })}
                    />
                  ))}
                </ScrollView>
              ) : null}
            </View>
          </BklitCard>

          {error && (error.kind === "url" || error.kind === "slug") ? (
            <Text style={[styles.inlineError, { color: colors.negative }]}>
              {error.message}
            </Text>
          ) : null}

          <View>
            <SectionLabel>Organization</SectionLabel>
            <BklitCard>
              <View style={styles.stackedField}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Comment
                </Text>
                <TextInput
                  onChangeText={(comment) => editor.patchFields({ comment })}
                  placeholder="Optional note to identify this link"
                  placeholderTextColor={colors.subtle}
                  style={[styles.plainInput, { color: colors.fg }]}
                  value={editor.fields.comment}
                />
              </View>

              <Hairline insetLeft={BKLIT_SPACING.cardPad} />

              <View style={styles.stackedField}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Tags
                </Text>
                {editor.fields.tags.length > 0 ? (
                  <View style={styles.tagsWrap}>
                    {editor.fields.tags.map((tag) => (
                      <Pressable
                        key={tag}
                        onPress={() => editor.removeTag(tag)}
                        style={[
                          styles.tagPill,
                          {
                            backgroundColor: colors.primary,
                            borderColor: colors.primary,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.tagText, { color: colors.primaryFg }]}
                        >
                          #{tag}
                        </Text>
                        <X
                          color={colors.primaryFg}
                          size={12}
                          strokeWidth={2.4}
                        />
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={(text) => {
                    if (/[,\s]/.test(text)) {
                      editor.addTag(text);
                    } else {
                      editor.setTagDraft(text);
                      editor.clearErrorKind("tag");
                    }
                  }}
                  onSubmitEditing={() => editor.addTag()}
                  placeholder="Type a tag and press space or enter..."
                  placeholderTextColor={colors.subtle}
                  returnKeyType="done"
                  style={[styles.plainInput, { color: colors.fg }]}
                  value={editor.tagDraft}
                />

                {suggestedTags.length > 0 ? (
                  <ScrollView
                    contentContainerStyle={styles.suggestedRow}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                  >
                    {suggestedTags.map((tag) => (
                      <Pressable
                        key={tag}
                        onPress={() => editor.addTag(tag)}
                        style={[
                          styles.suggestChip,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.suggestText, { color: colors.muted }]}
                        >
                          +#{tag}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}
              </View>
            </BklitCard>
          </View>

          {error?.kind === "tag" ? (
            <Text style={[styles.inlineError, { color: colors.negative }]}>
              {error.message}
            </Text>
          ) : null}

          <AdvancedFields
            busy={busy}
            fields={editor.fields}
            forceOpenGroup={forceOpenGroup}
            hadStoredPassword={Boolean(
              editor.existing?.password && editor.existing.password.length > 0
            )}
            isEditing={editor.isEditing}
            onChange={(patch) => {
              editor.patchFields(patch);
              if (
                patch.expirationDate !== undefined ||
                patch.hasExpiration !== undefined
              ) {
                editor.clearErrorKind("expiration");
              }
              if (
                patch.hasPassword !== undefined ||
                patch.passwordInput !== undefined
              ) {
                editor.clearErrorKind("password");
              }
              if (
                patch.title !== undefined ||
                patch.description !== undefined ||
                patch.image !== undefined ||
                patch.favicon !== undefined
              ) {
                editor.clearErrorKind("og");
              }
              if (
                patch.apple !== undefined ||
                patch.google !== undefined ||
                patch.geoEntries !== undefined
              ) {
                editor.clearErrorKind("redirects");
              }
            }}
            onSuggestAiOg={editor.suggestAiOg}
            onUploadFavicon={() => editor.uploadMedia("favicon")}
            onUploadImage={() => editor.uploadMedia("image")}
          />

          {error &&
          error.kind !== "url" &&
          error.kind !== "slug" &&
          error.kind !== "tag" ? (
            <Text style={[styles.inlineError, { color: colors.negative }]}>
              {error.message}
            </Text>
          ) : null}
    </ScrollView>
  );

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !editor.dirty && !saving }} />

      {Platform.OS === "ios" ? (
        <>
          <Stack.Title>
            {saving
              ? editor.isEditing
                ? "Saving…"
                : "Creating…"
              : editor.isEditing
                ? "Edit Link"
                : "New Link"}
          </Stack.Title>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              accessibilityLabel="Close"
              disabled={saving}
              icon="xmark"
              onPress={handleClose}
            >
              Close
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button
              accessibilityLabel={editor.isEditing ? "Save link" : "Create link"}
              disabled={!canSave}
              icon="checkmark"
              onPress={editor.save}
              variant="prominent"
            >
              {editor.isEditing ? "Save" : "Create"}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        </>
      ) : (
        <ModalSheetHeader
          closeDisabled={saving}
          onClose={handleClose}
          primaryAction={{
            label: editor.isEditing ? "Save" : "Create",
            onPress: editor.save,
            disabled: !canSave,
            loading: saving,
          }}
          subtitle={source === "share" ? "From Share Sheet" : undefined}
          title={editor.isEditing ? "Edit Link" : "New Link"}
        />
      )}

      {editor.loadingExisting ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={colors.muted} size="small" />
        </View>
      ) : editor.loadFailed ? (
        <View
          style={[
            styles.loadingWrap,
            {
              paddingLeft: layout.paddingLeft,
              paddingRight: layout.paddingRight,
            },
          ]}
        >
          <EmptyState
            actionLabel="Close"
            description="Could not load this link from your instance."
            icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
            onAction={() => router.back()}
            title="Link unavailable"
          />
        </View>
      ) : Platform.OS === "ios" ? (
        editorScrollView
      ) : (
        <KeyboardAvoidingView
          behavior="height"
          keyboardVerticalOffset={60}
          style={styles.flex}
        >
          {editorScrollView}
        </KeyboardAvoidingView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingTop: 14,
    gap: 16,
  },
  stackedField: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    gap: 8,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  inlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: BKLIT_RADIUS.pill,
  },
  inlineBtnText: {
    fontSize: 11,
    fontWeight: "600",
  },
  lockedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  lockedText: {
    fontSize: 11,
    fontWeight: "500",
  },
  urlInput: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    minHeight: 36,
    paddingVertical: 4,
  },
  duplicateBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  duplicateText: {
    flex: 1,
    fontSize: 12,
  },
  duplicateSlug: {
    fontFamily: MONO_FONT,
    fontWeight: "600",
  },
  previewHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  slugBox: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  slugPrefix: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    maxWidth: "48%",
  },
  slugInput: {
    flex: 1,
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: "600",
    paddingVertical: 6,
  },
  slugActionRow: {
    flexDirection: "row",
    gap: 8,
  },
  slugActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 40,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  slugActionLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  domainRow: {
    flexDirection: "row",
    gap: 8,
    paddingTop: 2,
  },
  plainInput: {
    fontSize: 15,
    paddingVertical: 3,
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tagPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BKLIT_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tagText: { fontSize: 12, fontWeight: "600" },
  suggestedRow: {
    flexDirection: "row",
    gap: 6,
    paddingTop: 2,
  },
  suggestChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BKLIT_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  suggestText: {
    fontSize: 12,
    fontWeight: "500",
  },
  inlineError: { fontSize: 13, paddingHorizontal: 6, lineHeight: 18 },
});
