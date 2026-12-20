import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import HistoryItem from "./HistoryItem.vue";

const entry = {
  id: 1,
  title_id: 1,
  title: "Alpha",
  display_name: null,
  year: 2020,
  sort_order: 0,
};

describe("HistoryItem", () => {
  it("restores the year instead of saving one outside 1900-2100", async () => {
    const wrapper = mount(HistoryItem, { props: { entry } });
    const year = wrapper.get<HTMLInputElement>('input[placeholder="年"]');

    await year.setValue("2200");
    await year.trigger("blur");

    expect(wrapper.emitted("update")).toBeUndefined();
    expect(year.element.value).toBe("2020");
  });

  it("saves a changed year inside the range", async () => {
    const wrapper = mount(HistoryItem, { props: { entry } });
    const year = wrapper.get('input[placeholder="年"]');

    await year.setValue("2021");
    await year.trigger("blur");

    expect(wrapper.emitted("update")).toEqual([
      [{ display_name: null, year: 2021 }],
    ]);
  });
});
