import { beforeEach, expect, it, vi } from "vitest";
import {
  loadInstances,
  persistMetaList,
  resolveInstanceId,
  saveCredentials,
} from "@/lib/session/storage";

const store = new Map<string, string>();
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => store.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => store.set(key, value),
  deleteItemAsync: async (key: string) => store.delete(key),
}));

beforeEach(() => store.clear());

it("keeps credentials separate when adding the original address of a renamed instance", async () => {
  const url = "https://a.test";
  const moved = {
    id: resolveInstanceId([], url),
    serverURL: "https://b.test",
    serverDisplay: "b.test",
    token: "first",
  };
  const added = {
    id: resolveInstanceId([moved], url),
    serverURL: url,
    serverDisplay: "a.test",
    token: "",
    cfAccessClientId: "client",
    cfAccessClientSecret: "second",
  };
  await saveCredentials(moved);
  await saveCredentials(added);
  await persistMetaList([moved, added]);
  const { hydrated } = await loadInstances();
  expect(hydrated.map((item) => [item.token, item.cfAccessClientSecret])).toEqual([
    ["first", undefined],
    ["", "second"],
  ]);
  expect(resolveInstanceId(hydrated, url)).toBe(added.id);
  expect(resolveInstanceId(hydrated, url, moved.id)).toBe(moved.id);
  expect(() => resolveInstanceId(hydrated, url, "removed")).toThrow(/removed/);
});

it("migrates a legacy token and removes it when switching to Access only", async () => {
  store.set("sink.auth.serverURL", "sink.cool");
  store.set("sink.auth.siteToken", "legacy-token");
  const { hydrated: [original] } = await loadInstances();
  expect(original.token).toBe("legacy-token");
  const updated = {
    ...original,
    token: "",
    cfAccessClientId: "client",
    cfAccessClientSecret: "access-secret",
  };
  await saveCredentials(updated);
  await persistMetaList([updated]);
  expect((await loadInstances()).hydrated).toEqual([updated]);
  expect(store.get("sink.instances.v1")).not.toContain("access-secret");
});
