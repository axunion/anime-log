import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import TitleSearchItem from "./TitleSearchItem.vue";

async function editYear(value: string) {
  const wrapper = mount(TitleSearchItem, {
    props: { id: 1, titleName: "Alpha", year: 2020, selected: false },
  });
  await wrapper.get(".action-buttons button").trigger("click");
  const year = wrapper.get(".edit-input--year");
  await year.setValue(value);
  await year.trigger("keydown", { key: "Enter" });
  return wrapper;
}

describe("TitleSearchItem", () => {
  it("does not save a year outside 1900-2100", async () => {
    const wrapper = await editYear("1850");
    expect(wrapper.emitted("update")).toBeUndefined();
  });

  it("keeps the edit open with its title when the year is rejected", async () => {
    const wrapper = mount(TitleSearchItem, {
      props: { id: 1, titleName: "Alpha", year: 2020, selected: false },
    });
    await wrapper.get(".action-buttons button").trigger("click");
    await wrapper.get(".edit-input--title").setValue("Beta");
    await wrapper.get(".edit-input--year").setValue("202");
    await wrapper.get(".btn-action--confirm").trigger("click");

    const title = wrapper.get<HTMLInputElement>(".edit-input--title");
    expect(title.element.value).toBe("Beta");
    expect(wrapper.emitted("update")).toBeUndefined();
  });

  it("explains a rejected year until it is corrected", async () => {
    const wrapper = await editYear("202");
    expect(wrapper.get('[role="alert"]').text()).toBe(
      "年は1900〜2100で入力してください",
    );

    await wrapper.get(".edit-input--year").setValue("2021");
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it("does not show the year message before the edit is submitted", async () => {
    const wrapper = await editYear("202");
    await wrapper.get(".edit-input--year").trigger("keydown", { key: "Esc" });
    await wrapper.get(".action-buttons button").trigger("click");
    await wrapper.get(".edit-input--year").setValue("20");
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it("saves a year inside the range", async () => {
    const wrapper = await editYear("2021");
    expect(wrapper.emitted("update")).toEqual([
      [1, { title: "Alpha", year: 2021 }],
    ]);
  });
});
