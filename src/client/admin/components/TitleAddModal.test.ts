import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const addTitleMock = vi.hoisted(() => vi.fn());

vi.mock("../../composables/useTitles", () => ({
  useTitles: () => ({ addTitle: addTitleMock }),
}));

import TitleAddModal from "./TitleAddModal.vue";

const ModalStub = {
  props: ["open"],
  template: '<div v-if="open"><slot /><slot name="footer" /></div>',
};

function mountModal() {
  return mount(TitleAddModal, {
    props: { open: true },
    global: { stubs: { Modal: ModalStub } },
  });
}

describe("TitleAddModal", () => {
  beforeEach(() => {
    addTitleMock.mockReset();
    addTitleMock.mockResolvedValue(1);
  });

  it("explains and blocks a year outside 1900-2100", async () => {
    const wrapper = mountModal();
    await wrapper.get('input[placeholder="タイトル名"]').setValue("Alpha");
    await wrapper.get('input[placeholder="年"]').setValue("1850");

    expect(wrapper.text()).toContain("年は1900〜2100で入力してください");
    expect(
      wrapper.get('button[type="submit"]').attributes("disabled"),
    ).toBeDefined();

    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(addTitleMock).not.toHaveBeenCalled();
  });

  it("does not complain while a valid year is still being typed", async () => {
    const wrapper = mountModal();
    await wrapper.get('input[placeholder="年"]').setValue("202");

    expect(wrapper.text()).not.toContain("年は1900〜2100");
  });

  it("submits a year inside the range", async () => {
    const wrapper = mountModal();
    await wrapper.get('input[placeholder="タイトル名"]').setValue("Alpha");
    await wrapper.get('input[placeholder="年"]').setValue("2024");

    expect(wrapper.text()).not.toContain("年は1900〜2100");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(addTitleMock).toHaveBeenCalledWith("Alpha", 2024, []);
  });
});
