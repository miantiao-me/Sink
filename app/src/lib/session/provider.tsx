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
import {
  deleteCredentials,
  loadInstances,
  persistMetaList,
  resolveInstanceId,
  saveActiveId,
  saveCredentials,
} from "./storage";

function createClientForInstance(inst: SavedInstance): SinkAPI {
  return new SinkAPI(inst.serverURL, inst.token, {
    cfAccessClientId: inst.cfAccessClientId,
    cfAccessClientSecret: inst.cfAccessClientSecret,
  });
}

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

export interface ConnectInstanceOptions {
  instanceId?: string;
  label?: string;
  cfAccessClientId?: string;
  cfAccessClientSecret?: string;
}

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
  connect: (
    rawServer: string,
    rawToken: string,
    options?: ConnectInstanceOptions
  ) => Promise<void>;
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
        const { hydrated, savedActiveId } = await loadInstances();
        if (!active) return;

        if (hydrated.length === 0) {
          commitState({ status: "disconnected", instances: [] });
          return;
        }

        const current =
          hydrated.find((i) => i.id === savedActiveId) ?? hydrated[0];
        const client = createClientForInstance(current);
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
    async (
      rawServer: string,
      rawToken: string,
      options?: ConnectInstanceOptions
    ) => {
      const normalized = normalizeServerURL(rawServer);
      if (!normalized) throw new APIError("invalidServerURL");

      const token = rawToken.trim();
      const cfAccessClientId = options?.cfAccessClientId?.trim() || undefined;
      const cfAccessClientSecret =
        options?.cfAccessClientSecret?.trim() || undefined;
      const label = options?.label?.trim() || undefined;

      const client = new SinkAPI(normalized, token, {
        cfAccessClientId,
        cfAccessClientSecret,
      });
      const [info, instanceConfig] = await Promise.all([
        client.verify(),
        client.publicConfig().catch(() => null),
      ]);

      const opSeq = ++opSeqRef.current;
      const current = stateRef.current;
      const existing = current.status === "hydrating" ? [] : current.instances;
      const id = resolveInstanceId(existing, normalized, options?.instanceId);

      const saved = applyVerifyInfo(
        {
          id,
          serverURL: normalized,
          serverDisplay: extractInstanceDisplay(normalized),
          token,
          label,
          cfAccessClientId,
          cfAccessClientSecret,
        },
        info
      );

      const nextInstances = existing.some((item) => item.id === id)
        ? existing.map((item) => (item.id === id ? saved : item))
        : [...existing, saved];

      const isEditingInactive =
        Boolean(options?.instanceId) &&
        current.status === "connected" &&
        current.activeId !== id;

      await saveCredentials(saved);
      await persistMetaList(nextInstances);
      if (!isEditingInactive) await saveActiveId(id);

      if (opSeq !== opSeqRef.current) return;

      if (isEditingInactive && current.status === "connected") {
        commitState({
          ...current,
          instances: nextInstances,
        });
        return;
      }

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
      const createdClient = createClientForInstance(target);
      commitState({
        status: "connected",
        api: createdClient,
        activeId: target.id,
        instances: current.instances,
        instanceConfig: null,
        reauthRequired: false,
      });

      await saveActiveId(target.id).catch(() => {});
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

      await deleteCredentials(id);
      if (remaining.length === 0) {
        await Promise.allSettled([persistMetaList([]), saveActiveId(null)]);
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
      const nextClient = createClientForInstance(nextActive);
      await Promise.all([
        persistMetaList(remaining).catch(() => {}),
        saveActiveId(nextActive.id).catch(() => {}),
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
