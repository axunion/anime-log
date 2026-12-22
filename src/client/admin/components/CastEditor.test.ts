import type { TitleDetail } from "@shared/types";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const loadCastMock = vi.hoisted(() => vi.fn());
const clearCastMock = vi.hoisted(() => vi.fn());
const replaceCastMock = vi.hoisted(() => vi.fn());

vi.mock("../../composables/useCastView", async () => {
  const { ref } = await import("vue");
  const selectedDetail = ref<TitleDetail | null>(null);
  const castError = ref<Error | null>(null);
  const castLoading = ref(false);
  return {
    useCastView: () => ({
      selectedDetail,
      castError,
      castLoading,
      loadCast: loadCastMock,
      clearCast: clearCastMock,
    }),
  };
});

vi.mock("../../composables/useCastEdit", () => ({
  useCastEdit: () => ({ replaceCast: replaceCastMock }),
}));

import { useCastView } from "../../composables/useCastView";
import CastEditor from "./CastEditor.vue";

const { selectedDetail, castError, castLoading } = useCastView();

const alpha: TitleDetail = {
  id: 1,
  title: "Alpha",
  year: 2001,
  cast: [{ id: 10, actor_name: "Actor A", character_name: "Hero" }],
};

const beta: TitleDetail = {
  id: 2,
  title: "Beta",
  year: 2005,
  cast: [{ id: 20, actor_name: "Actor C", character_name: "Sidekick" }],
};

const ModalStub = {
  props: ["open"],
  template: '<div v-if="open"><slot /><slot name="footer" /></div>',
};

function button(wrapper: VueWrapper, label: string) {
  const found = wrapper.findAll("button").find((b) => b.text() === label);
  if (!found) throw new Error(`button "${label}" not found`);
  return found;
}

async function mountWithTitle(id: number) {
  const wrapper = mount(CastEditor, {
    props: { selectedTitleId: null, selectedTitleName: "" },
    global: { stubs: { Modal: ModalStub } },
  });
  await wrapper.setProps({ selectedTitleId: id, selectedTitleName: "Alpha" });
  await flushPromises();
  return wrapper;
}

describe("CastEditor", () => {
  beforeEach(() => {
    selectedDetail.value = null;
    castError.value = null;
    castLoading.value = false;
    loadCastMock.mockReset();
    loadCastMock.mockImplementation(async (id: number) => {
      selectedDetail.value = id === 1 ? alpha : beta;
    });
    clearCastMock.mockReset();
    replaceCastMock.mockReset();
    replaceCastMock.mockResolvedValue(undefined);
  });

  it("shows the cast of the selected title", async () => {
    const wrapper = await mountWithTitle(1);

    const actor = wrapper.get<HTMLInputElement>('input[placeholder="声優名"]');
    expect(actor.element.value).toBe("Actor A");
  });

  it("ignores a loaded detail that belongs to another title", async () => {
    loadCastMock.mockImplementation(async () => {});
    selectedDetail.value = alpha;
    const wrapper = await mountWithTitle(2);

    selectedDetail.value = { ...alpha };
    await flushPromises();
    expect(wrapper.findAll('input[placeholder="声優名"]')).toHaveLength(0);
  });

  it("shows the load error and blocks editing when the cast fails to load", async () => {
    loadCastMock.mockImplementation(async () => {
      selectedDetail.value = null;
      castError.value = new Error("network error");
    });
    const wrapper = await mountWithTitle(1);

    expect(wrapper.get('[role="alert"]').text()).toContain("network error");
    expect(button(wrapper, "追加").attributes("disabled")).toBeDefined();
    expect(button(wrapper, "保存").attributes("disabled")).toBeDefined();
  });

  it("blocks editing while the selected title's cast is still loading", async () => {
    const wrapper = await mountWithTitle(1);
    // Reselecting a title whose detail is already held must still wait for the new load.
    loadCastMock.mockImplementation(async () => {
      castLoading.value = true;
    });
    await wrapper.setProps({ selectedTitleId: null });
    selectedDetail.value = alpha;
    await wrapper.setProps({ selectedTitleId: 1 });
    await flushPromises();

    expect(button(wrapper, "追加").attributes("disabled")).toBeDefined();
    expect(button(wrapper, "クリア").attributes("disabled")).toBeDefined();
    expect(button(wrapper, "保存").attributes("disabled")).toBeDefined();
  });

  it("locks the rows while a save is in flight", async () => {
    let finishSave!: () => void;
    replaceCastMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    const wrapper = await mountWithTitle(1);
    const locked = () =>
      [
        ...wrapper.findAll(".cast-row input, .cast-row button"),
        button(wrapper, "追加"),
        button(wrapper, "クリア"),
      ].map((el) => el.attributes("disabled") !== undefined);

    await wrapper.get('input[placeholder="役名"]').setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    expect(locked()).toEqual([true, true, true, true, true]);

    finishSave();
    await flushPromises();
    expect(locked()).toEqual([false, false, false, false, false]);
  });

  it("locks only the title being saved", async () => {
    const finishSave = new Map<number, () => void>();
    replaceCastMock.mockImplementation(
      (id: number) =>
        new Promise<void>((resolve) => {
          finishSave.set(id, resolve);
        }),
    );
    const wrapper = await mountWithTitle(1);
    const character = () => wrapper.get('input[placeholder="役名"]');

    await character().setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    await wrapper.setProps({ selectedTitleId: 2, selectedTitleName: "Beta" });
    await flushPromises();
    expect(character().attributes("disabled")).toBeUndefined();
    expect(button(wrapper, "追加").attributes("disabled")).toBeUndefined();

    await character().setValue("Rival");
    await button(wrapper, "保存").trigger("click");
    finishSave.get(1)?.();
    await flushPromises();
    expect(character().attributes("disabled")).toBeDefined();

    finishSave.get(2)?.();
    await flushPromises();
    expect(character().attributes("disabled")).toBeUndefined();
  });

  it("reloads a title reselected mid-save and stays locked until it lands", async () => {
    let finishSave!: () => void;
    replaceCastMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    const wrapper = await mountWithTitle(1);
    const character = () =>
      wrapper.get<HTMLInputElement>('input[placeholder="役名"]');

    await character().setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    await wrapper.setProps({ selectedTitleId: 2, selectedTitleName: "Beta" });
    await flushPromises();
    // This load reads the cast from before the save.
    await wrapper.setProps({ selectedTitleId: 1, selectedTitleName: "Alpha" });
    await flushPromises();
    expect(character().attributes("disabled")).toBeDefined();

    let finishLoad!: () => void;
    loadCastMock.mockImplementation(async () => {
      castLoading.value = true;
      await new Promise<void>((resolve) => {
        finishLoad = resolve;
      });
      selectedDetail.value = {
        ...alpha,
        cast: [{ id: 11, actor_name: "Actor A", character_name: "Stored" }],
      };
      castLoading.value = false;
    });
    finishSave();
    await flushPromises();
    expect(wrapper.findAll(".cast-row")).toHaveLength(0);
    expect(button(wrapper, "追加").attributes("disabled")).toBeDefined();

    finishLoad();
    await flushPromises();
    expect(character().element.value).toBe("Stored");
    expect(character().attributes("disabled")).toBeUndefined();
  });

  it("does not keep the pre-save cast when the reload after a reselected save fails", async () => {
    let finishSave!: () => void;
    replaceCastMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    await wrapper.setProps({ selectedTitleId: 2, selectedTitleName: "Beta" });
    await flushPromises();
    await wrapper.setProps({ selectedTitleId: 1, selectedTitleName: "Alpha" });
    await flushPromises();

    loadCastMock.mockImplementation(async () => {
      selectedDetail.value = null;
      castError.value = new Error("network error");
    });
    finishSave();
    await flushPromises();

    expect(wrapper.findAll(".cast-row")).toHaveLength(0);
    expect(wrapper.get('[role="alert"]').text()).toContain("network error");
  });

  it("reloads a reselected title whose save failed, since it may still have been stored", async () => {
    let failSave!: (err: Error) => void;
    replaceCastMock.mockImplementation(
      () =>
        new Promise<void>((_, reject) => {
          failSave = reject;
        }),
    );
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    await wrapper.setProps({ selectedTitleId: 2, selectedTitleName: "Beta" });
    await flushPromises();
    await wrapper.setProps({ selectedTitleId: 1, selectedTitleName: "Alpha" });
    await flushPromises();

    loadCastMock.mockImplementation(async () => {
      selectedDetail.value = {
        ...alpha,
        cast: [{ id: 11, actor_name: "Actor A", character_name: "Villain" }],
      };
    });
    failSave(new Error("Gateway Timeout"));
    await flushPromises();

    const character = wrapper.get<HTMLInputElement>(
      'input[placeholder="役名"]',
    );
    expect(character.element.value).toBe("Villain");
    expect(wrapper.get('[role="alert"]').text()).toBe(
      "保存に失敗しました: Gateway Timeout",
    );
  });

  it("does not import pasted rows while a save is in flight", async () => {
    let finishSave!: () => void;
    replaceCastMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue("Villain");
    await button(wrapper, "追加").trigger("click");
    await wrapper.get("textarea").setValue("Actor B\tRival");
    await button(wrapper, "保存").trigger("click");
    expect(button(wrapper, "取り込む").attributes("disabled")).toBeDefined();

    finishSave();
    await flushPromises();
    await button(wrapper, "取り込む").trigger("click");
    const actors = wrapper
      .findAll<HTMLInputElement>('input[placeholder="声優名"]')
      .map((i) => i.element.value);
    expect(actors).toEqual(["Actor A", "Actor B"]);
  });

  it("does not apply a save that finishes after another title was selected", async () => {
    let finishSave!: () => void;
    replaceCastMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    await wrapper.setProps({ selectedTitleId: 2, selectedTitleName: "Beta" });
    await flushPromises();
    finishSave();
    await flushPromises();

    const actors = wrapper
      .findAll<HTMLInputElement>('input[placeholder="声優名"]')
      .map((i) => i.element.value);
    expect(actors).toEqual(["Actor C"]);
    expect(button(wrapper, "保存").attributes("disabled")).toBeDefined();
  });

  it("names the title when its save fails after another title was selected", async () => {
    let failSave!: (err: Error) => void;
    replaceCastMock.mockImplementation(
      () =>
        new Promise<void>((_, reject) => {
          failSave = reject;
        }),
    );
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    await wrapper.setProps({ selectedTitleId: 2, selectedTitleName: "Beta" });
    await flushPromises();
    failSave(new Error("Bad Request"));
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toBe(
      "「Alpha」の保存に失敗しました: Bad Request",
    );
    const actors = wrapper
      .findAll<HTMLInputElement>('input[placeholder="声優名"]')
      .map((i) => i.element.value);
    expect(actors).toEqual(["Actor C"]);
  });

  it("names rows missing a field and does not save them", async () => {
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue("");
    expect(wrapper.text()).toContain("1行目");
    expect(button(wrapper, "保存").attributes("disabled")).toBeDefined();

    await button(wrapper, "保存").trigger("click");
    await flushPromises();
    expect(replaceCastMock).not.toHaveBeenCalled();
  });

  it("saves trimmed rows and shows what was saved", async () => {
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue(" Villain ");
    await button(wrapper, "保存").trigger("click");
    await flushPromises();

    expect(replaceCastMock).toHaveBeenCalledWith(1, [
      { actor_name: "Actor A", character_name: "Villain" },
    ]);
    const character = wrapper.get<HTMLInputElement>(
      'input[placeholder="役名"]',
    );
    expect(character.element.value).toBe("Villain");
    expect(button(wrapper, "保存").attributes("disabled")).toBeDefined();
  });

  it("shows the error and keeps the edits when saving fails", async () => {
    replaceCastMock.mockRejectedValue(new Error("Bad Request"));
    const wrapper = await mountWithTitle(1);

    await wrapper.get('input[placeholder="役名"]').setValue("Villain");
    await button(wrapper, "保存").trigger("click");
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toContain("Bad Request");
    const character = wrapper.get<HTMLInputElement>(
      'input[placeholder="役名"]',
    );
    expect(character.element.value).toBe("Villain");
    expect(button(wrapper, "保存").attributes("disabled")).toBeUndefined();
  });

  it("reports pasted lines missing a field and imports nothing until fixed", async () => {
    const wrapper = await mountWithTitle(1);

    await button(wrapper, "追加").trigger("click");
    await wrapper.get("textarea").setValue("Actor B\nActor C\tSidekick");
    expect(wrapper.text()).toContain("1行目");
    expect(button(wrapper, "取り込む").attributes("disabled")).toBeDefined();

    await wrapper
      .get("textarea")
      .setValue("Actor B\tVillain\nActor C\tSidekick");
    await button(wrapper, "取り込む").trigger("click");

    const actors = wrapper
      .findAll<HTMLInputElement>('input[placeholder="声優名"]')
      .map((i) => i.element.value);
    expect(actors).toEqual(["Actor A", "Actor B", "Actor C"]);
  });
});
