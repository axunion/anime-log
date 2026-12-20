<script setup lang="ts">
import { Plus } from "@lucide/vue";
import { MAX_YEAR, MIN_YEAR } from "@shared/constants";
import { computed, ref } from "vue";
import Modal from "../../components/AppModal.vue";
import { useTitles } from "../../composables/useTitles";
import { parseCastTsv } from "../../lib/castInput";
import { parseYear } from "../../lib/year";

defineProps<{ open: boolean }>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  added: [id: number, title: string];
}>();

const { addTitle } = useTitles();

const title = ref("");
const year = ref("");
const castText = ref("");
const saving = ref(false);
const submitError = ref("");

const parsedCast = computed(() => parseCastTsv(castText.value));
const parsedYear = computed(() => parseYear(year.value));
// Wait for all four digits (or a non-digit) so typing a valid year doesn't flash the message.
const showYearError = computed(
  () =>
    parsedYear.value === null &&
    (/\D/.test(year.value.trim()) || year.value.trim().length >= 4),
);

const canSubmit = computed(
  () =>
    !saving.value &&
    !!title.value.trim() &&
    parsedYear.value !== null &&
    parsedCast.value.invalid.length === 0,
);

function reset() {
  title.value = "";
  year.value = "";
  castText.value = "";
  submitError.value = "";
}

function onCancel() {
  emit("update:open", false);
  reset();
}

async function onSubmit() {
  const yr = parsedYear.value;
  if (!canSubmit.value || yr === null) return;
  const name = title.value.trim();
  submitError.value = "";
  saving.value = true;
  let id: number;
  try {
    id = await addTitle(name, yr, parsedCast.value.cast);
  } catch (err) {
    // The App.vue banner sits behind the overlay, so show the error here too.
    submitError.value = err instanceof Error ? err.message : String(err);
    return;
  } finally {
    saving.value = false;
  }
  emit("update:open", false);
  reset();
  emit("added", id, name);
}
</script>

<template>
	<Modal :open="open" @update:open="emit('update:open', $event)" title="タイトルを追加" size="md" :close-on-overlay="false" @close="reset">
		<form id="title-add-form" @submit.prevent="onSubmit">
			<div class="admin-form">
				<input class="admin-form-input" v-model="title" type="text" placeholder="タイトル名" />
				<input class="admin-form-input admin-form-input--narrow" v-model="year" type="text" inputmode="numeric" maxlength="4" placeholder="年" />
			</div>
			<textarea
				class="admin-form-textarea"
				v-model="castText"
				placeholder="声優名&#9;役名（1行1件、タブ区切り）"
				spellcheck="false"
			/>
			<p v-if="showYearError" class="form-message">
				年は{{ MIN_YEAR }}〜{{ MAX_YEAR }}で入力してください
			</p>
			<p v-if="parsedCast.invalid.length" class="form-message">
				{{ parsedCast.invalid.join(", ") }}行目: 声優名と役名をタブ区切りで入力してください
			</p>
			<p v-if="submitError" class="form-message" role="alert">{{ submitError }}</p>
		</form>
		<template #footer>
			<button class="btn btn--ghost" type="button" @click="onCancel">キャンセル</button>
			<button class="btn btn--primary" type="submit" form="title-add-form" :disabled="!canSubmit">
				<Plus :size="13" :stroke-width="2.5" />
				追加
			</button>
		</template>
	</Modal>
</template>

<style scoped>
@import "../styles/admin-shared.css";
</style>
