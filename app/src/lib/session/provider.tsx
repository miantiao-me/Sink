import * as SecureStore from "expo-secure-store";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SinkAPI } from "../api/client";
import {
  APIError,
  type PublicInstanceConfig,
  type SavedInstance,
  type VerifyResponse,
} from "../api/types";
import { extractInstanceDisplay, normalizeServerURL } from "../formatters";

// Legacy single-instance keys (migrated automatically on first launch).
const LEGACY_SERVER_URL_KEY = "sink.auth.serverURL";
const LEGACY_SITE_TOKEN_KEY = "sink.auth.siteToken";

const INSTANCES_META_KEY = "sink.instances.v1";
const ACTIVE_INSTANCE_KEY = "sink.instances.activeId";

interface StoredInstanceMeta {
  id: string;
  serverURL: string;
  serverDisplay: string;
  name?: string;
  verifiedUser?: string;
  isAdmin?: boolean;
  disableOg?: boolean;
  redirectWithQuery?: boolean;
}

function tokenKeyFor(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `sink.instance.tok.${safe}`;
}

function shortHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function makeInstanceId(serverURL: string): string {
  // Deterministic safe id preserving scheme + full path via hash so
  // http vs https and sibling subpaths never collide.
  const schemePrefix = serverURL.toLowerCase().startsWith("http://") ? "h_" : "";
  const clean = serverURL
    .replace(/^https?:\/\//i, "")
    .replace(/[^a-zA-Z0-9.-]/g, "_")
    .slice(0, 48);
  const hash = shortHash(serverURL.toLowerCase());
  return `${schemePrefix}${clean || "inst"}_${hash}`;
}

async function persistMetaList(list: SavedInstance[]): Promise<void> {
  const meta: StoredInstanceMeta[] = list.map((inst) => ({
    id: inst.id,
    serverURL: inst.serverURL,
    serverDisplay: inst.serverDisplay,
    name: inst.name,
    verifiedUser: inst.verifiedUser,
    isAdmin: inst.isAdmin,
    disableOg: inst.disableOg,
    redirectWithQuery: inst.redirectWithQuery,
  }));
  await SecureStore.setItemAsync(INSTANCES_META_KEY, JSON.stringify(meta));
}

/** Explicit discriminated union eliminates disconnected-with-api impossible states. */
export type SessionState =
  | { status: "hydrating" }
  | { status: "disconnected"; instances: SavedInstance[] }
  | {
      status: "connected";
      api: SinkAPI;
      activeId: string;
      instances: SavedInstance[];
      instanceConfig: PublicInstanceConfig | null;
      reauthRequired: boolean;
    };

export type SessionStatus = SessionState["status"];

interface SessionContextValue {
  status: SessionStatus;
  api: SinkAPI | null;
  instances: SavedInstance[];
  activeInstance: SavedInstance | null;
  instanceConfig: PublicInstanceConfig | null;
  serverURL: string;
  serverDisplay: string;
  instanceName: string;
  verifiedUser: string;
  isAdmin: boolean;
  disableOg: boolean;
  redirectWithQuery: boolean;
  reauthRequired: boolean;
  connect: (rawServer: string, rawToken: string) => Promise<void>;
  switchInstance: (id: string) => Promise<void>;
  removeInstance: (id: string) => Promise<void>;
  disconnect: () => Promise<void>;
  handleAuthFailure: () => void;
  dismissReauth: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function applyVerifyInfo(
  inst: SavedInstance,
  info: VerifyResponse
): SavedInstance {
  return {
    ...inst,
    name: info.name ?? inst.name,
    verifiedUser: info.userEmail ?? inst.verifiedUser ?? "",
    isAdmin: info.isAdmin ?? inst.isAdmin,
    disableOg: info.disableOg ?? inst.disableOg,
    redirectWithQuery: info.redirectWithQuery ?? inst.redirectWithQuery,
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "hydrating" });
  const stateRef = useRef<SessionState>(state);
  stateRef.current = state;
  const opSeqRef = useRef(0);

  const commitState = useCallback((next: SessionState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const verifyClient = useCallback(
    async (client: SinkAPI, instanceId: string) => {
      const [verifyResult, configResult] = await Promise.allSettled([
        client.verify(),
        client.publicConfig(),
      ]);

      const current = stateRef.current;
      if (current.status !== "connected" || current.api !== client) return;

      if (verifyResult.status === "fulfilled") {
        const info = verifyResult.value;
        const nextConfig =
          configResult.status === "fulfilled"
            ? configResult.value
            : current.instanceConfig;
        const nextInstances = current.instances.map((item) =>
          item.id === instanceId ? applyVerifyInfo(item, info) : item
        );
        commitState({
          ...current,
          instances: nextInstances,
          instanceConfig: nextConfig,
        });
        persistMetaList(nextInstances).catch(() => {});
        return;
      }

      const err = verifyResult.reason;
      if (err instanceof APIError && err.code === "unauthorized") {
        commitState({ ...current, reauthRequired: true });
      }
    },
    [commitState]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [rawMeta, savedActiveId] = await Promise.all([
          SecureStore.getItemAsync(INSTANCES_META_KEY),
          SecureStore.getItemAsync(ACTIVE_INSTANCE_KEY),
        ]);

        let hydrated: SavedInstance[] = [];

        if (rawMeta) {
          const parsed = JSON.parse(rawMeta) as StoredInstanceMeta[];
          if (Array.isArray(parsed)) {
            const loaded = await Promise.all(
              parsed.map(async (item) => {
                const token = await SecureStore.getItemAsync(
                  tokenKeyFor(item.id)
                );
                const normalized = normalizeServerURL(item.serverURL);
                if (!normalized || !token) return null;
                return {
                  ...item,
                  serverURL: normalized,
                  serverDisplay: extractInstanceDisplay(normalized),
                  token,
                } as SavedInstance;
              })
            );
            hydrated = loaded.filter(
              (item): item is SavedInstance => item !== null
            );
          }
        } else {
          // Seamless one-time migration from v2.0.0 single-instance keys.
          const [legacyServer, legacyToken] = await Promise.all([
            SecureStore.getItemAsync(LEGACY_SERVER_URL_KEY),
            SecureStore.getItemAsync(LEGACY_SITE_TOKEN_KEY),
          ]);
          const normalized = legacyServer
            ? normalizeServerURL(legacyServer)
            : null;
          if (normalized && legacyToken) {
            const id = makeInstanceId(normalized);
            const migrated: SavedInstance = {
              id,
              serverURL: normalized,
              serverDisplay: extractInstanceDisplay(normalized),
              token: legacyToken,
            };
            hydrated = [migrated];
            await Promise.all([
              persistMetaList(hydrated),
              SecureStore.setItemAsync(tokenKeyFor(id), legacyToken),
              SecureStore.setItemAsync(ACTIVE_INSTANCE_KEY, id),
            ]);
          }
        }

        if (!active) return;

        if (hydrated.length === 0) {
          commitState({ status: "disconnected", instances: [] });
          return;
        }

        const current =
          hydrated.find((i) => i.id === savedActiveId) ?? hydrated[0];
        const client = new SinkAPI(current.serverURL, current.token);
        commitState({
          status: "connected",
          api: client,
          activeId: current.id,
          instances: hydrated,
          instanceConfig: null,
          reauthRequired: false,
        });
        void verifyClient(client, current.id);
      } catch {
        if (active) commitState({ status: "disconnected", instances: [] });
      }
    })();
    return () => {
      active = false;
    };
  }, [commitState, verifyClient]);

  const connect = useCallback(
    async (rawServer: string, rawToken: string) => {
      const normalized = normalizeServerURL(rawServer);
      if (!normalized) throw new APIError("invalidServerURL");

      const token = rawToken.trim();
      const client = new SinkAPI(normalized, token);
      const [info, instanceConfig] = await Promise.all([
        client.verify(),
        client.publicConfig().catch(() => null),
      ]);

      const opSeq = ++opSeqRef.current;
      const current = stateRef.current;
      const existing = current.status === "hydrating" ? [] : current.instances;
      // Match existing instance by normalized serverURL first so legacy IDs update in-place.
      const existingByUrl = existing.find(
        (i) => i.serverURL.toLowerCase() === normalized.toLowerCase()
      );
      const id = existingByUrl?.id ?? makeInstanceId(normalized);

      const saved = applyVerifyInfo(
        {
          id,
          serverURL: normalized,
          serverDisplay: extractInstanceDisplay(normalized),
          token,
        },
        info
      );

      const idx = existing.findIndex((i) => i.id === id);
      const nextInstances =
        idx >= 0
          ? existing.map((item, i) => (i === idx ? saved : item))
          : [...existing, saved];

      await Promise.all([
        SecureStore.setItemAsync(tokenKeyFor(id), token),
        SecureStore.setItemAsync(ACTIVE_INSTANCE_KEY, id),
        persistMetaList(nextInstances),
      ]);

      if (opSeq !== opSeqRef.current) return;

      commitState({
        status: "connected",
        api: client,
        activeId: id,
        instances: nextInstances,
        instanceConfig,
        reauthRequired: false,
      });
    },
    [commitState]
  );

  const switchInstance = useCallback(
    async (id: string) => {
      const current = stateRef.current;
      if (current.status === "hydrating") return;
      if (current.status === "connected" && current.activeId === id) return;
      const target = current.instances.find((i) => i.id === id);
      if (!target) return;

      const opSeq = ++opSeqRef.current;
      const createdClient = new SinkAPI(target.serverURL, target.token);
      commitState({
        status: "connected",
        api: createdClient,
        activeId: target.id,
        instances: current.instances,
        instanceConfig: null,
        reauthRequired: false,
      });

      await SecureStore.setItemAsync(ACTIVE_INSTANCE_KEY, target.id).catch(
        () => {}
      );
      if (opSeq !== opSeqRef.current) return;
      void verifyClient(createdClient, target.id);
    },
    [commitState, verifyClient]
  );

  const removeInstance = useCallback(
    async (id: string) => {
      const current = stateRef.current;
      if (current.status === "hydrating") return;

      const opSeq = ++opSeqRef.current;
      const remaining = current.instances.filter((i) => i.id !== id);
      const removingActive =
        current.status === "connected" && current.activeId === id;

      await SecureStore.deleteItemAsync(tokenKeyFor(id)).catch(() => {});

      if (remaining.length === 0) {
        await Promise.all([
          persistMetaList([]).catch(() => {}),
          SecureStore.deleteItemAsync(ACTIVE_INSTANCE_KEY).catch(() => {}),
          SecureStore.deleteItemAsync(LEGACY_SERVER_URL_KEY).catch(() => {}),
          SecureStore.deleteItemAsync(LEGACY_SITE_TOKEN_KEY).catch(() => {}),
        ]);
        if (opSeq === opSeqRef.current) {
          commitState({ status: "disconnected", instances: [] });
        }
        return;
      }

      if (!removingActive && current.status === "connected") {
        await persistMetaList(remaining).catch(() => {});
        if (opSeq === opSeqRef.current) {
          commitState({ ...current, instances: remaining });
        }
        return;
      }

      const nextActive = remaining[0];
      const nextClient = new SinkAPI(nextActive.serverURL, nextActive.token);
      await Promise.all([
        persistMetaList(remaining).catch(() => {}),
        SecureStore.setItemAsync(ACTIVE_INSTANCE_KEY, nextActive.id).catch(
          () => {}
        ),
      ]);

      if (opSeq !== opSeqRef.current) return;
      commitState({
        status: "connected",
        api: nextClient,
        activeId: nextActive.id,
        instances: remaining,
        instanceConfig: null,
        reauthRequired: false,
      });
      void verifyClient(nextClient, nextActive.id);
    },
    [commitState, verifyClient]
  );

  const disconnect = useCallback(async () => {
    const current = stateRef.current;
    if (current.status === "connected") {
      await removeInstance(current.activeId);
    }
  }, [removeInstance]);

  const handleAuthFailure = useCallback(() => {
    setState((prev) => {
      if (prev.status !== "connected" || prev.reauthRequired) return prev;
      const next = { ...prev, reauthRequired: true };
      stateRef.current = next;
      return next;
    });
  }, []);

  const dismissReauth = useCallback(() => {
    setState((prev) => {
      if (prev.status !== "connected" || !prev.reauthRequired) return prev;
      const next = { ...prev, reauthRequired: false };
      stateRef.current = next;
      return next;
    });
  }, []);

  const value = useMemo<SessionContextValue>(() => {
    const connected = state.status === "connected" ? state : null;
    const instances = state.status === "hydrating" ? [] : state.instances;
    const activeInstance = connected
      ? (connected.instances.find((i) => i.id === connected.activeId) ?? null)
      : null;

    return {
      status: state.status,
      api: connected?.api ?? null,
      instances,
      activeInstance,
      instanceConfig: connected?.instanceConfig ?? null,
      serverURL: activeInstance?.serverURL ?? "",
      serverDisplay: activeInstance?.serverDisplay ?? "",
      instanceName: activeInstance?.name ?? "",
      verifiedUser: activeInstance?.verifiedUser ?? "",
      isAdmin: Boolean(activeInstance?.isAdmin),
      disableOg: Boolean(activeInstance?.disableOg),
      redirectWithQuery: Boolean(activeInstance?.redirectWithQuery),
      reauthRequired: connected?.reauthRequired ?? false,
      connect,
      switchInstance,
      removeInstance,
      disconnect,
      handleAuthFailure,
      dismissReauth,
    };
  }, [
    connect,
    disconnect,
    dismissReauth,
    handleAuthFailure,
    removeInstance,
    state,
    switchInstance,
  ]);

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used inside <SessionProvider>");
  }
  return ctx;
}
