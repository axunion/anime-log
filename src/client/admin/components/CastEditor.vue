<script setup lang="ts">
import { ClipboardList, Mic2, RotateCcw, Save, Trash2 } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import Modal from "../../components/AppModal.vue";
import { useCastEdit } from "../../composables/useCastEdit";
import { useCastView } from "../../composables/useCastView";
import { parseCastTsv, validateCast } from "../../lib/castInput";
import CastEditorRow from "./CastEditorRow.vue";

const props = defineProps<{
  selectedTitleId: number | null;
  selectedTitleName: string;
}>();

const { selectedDetail, castError, castLoading, loadCast, clearCast } =
  useCastView();
const { replaceCast } = useCastEdit();

type CastRow = { key: number; actor_name: string; character_name: string };
let nextKey = 0;

const rows = ref<CastRow[]>([]);
const savedRows = ref<CastRow[]>([]);
// Per title, because switching titles mid-save must not lock the newly selected one.
const savingIds = ref(new Set<number>());
// Bumped on every selection, so a save can tell its title was left and reselected.
let selection = 0;
const saveError = ref("");

const bulkOpen = ref(false);
const bulkText = ref("");

// Editing is allowed only once the selected title's own cast has loaded, so a
// failed or pending load is never mistaken for an empty cast and saved over it.
const loaded = computed(
  () =>
    props.selectedTitleId !== null &&
    !castLoading.value &&
    selectedDetail.value?.id === props.selectedTitleId,
);

const saving = computed(
  () =>
    props.selectedTitleId !== null &&
    savingIds.value.has(props.selectedTitleId),
);

// A finished load or save replaces the rows, which would discard anything typed
// meanwhile.
const locked = computed(() => !loaded.value || saving.value);

const validated = computed(() => validateCast(rows.value));
const bulkParsed = computed(() => parseCastTsv(bulkText.value));

const dirty = computed(
  () =>
    JSON.stringify(
      rows.value.map(({ actor_name, character_name }) => ({
        actor_name,
        character_name,
      })),
    ) !==
    JSON.stringify(
      savedRows.value.map(({ actor_name, character_name }) => ({
        actor_name,
        character_name,
      })),
    ),
);

const canSave = computed(
  () => !locked.value && dirty.value && validated.value.invalid.length === 0,
);

function castToRows(
  cast: { actor_name: string; character_name: string }[],
): CastRow[] {
  return cast.map((m) => ({
    key: nextKey++,
    actor_name: m.actor_name,
    character_name: m.character_name,
  }));
}

watch(
  () => props.selectedTitleId,
  (id) => {
    selection++;
    bulkOpen.value = false;
    bulkText.value = "";
    saveError.value = "";
    rows.value = [];
    savedRows.value = [];
    if (id === null) {
      clearCast();
      return;
    }
    void loadCast(id);
  },
);

watch(selectedDetail, (detail) => {
  if (!detail || detail.id !== props.selectedTitleId) return;
  rows.value = castToRows(detail.cast);
  savedRows.value = castToRows(detail.cast);
});

function clearAll() {
  rows.value = [];
}

function onCancel() {
  rows.value = savedRows.value.map((r) => ({ ...r }));
  saveError.value = "";
}

function removeRow(index: number) {
  rows.value.splice(index, 1);
}

function updateRow(
  index: number,
  field: keyof Omit<CastRow, "key">,
  value: string,
) {
  rows.value[index][field] = value;
}

function openBulk() {
  bulkText.value = "";
  bulkOpen.value = true;
}

function cancelBulk() {
  bulkOpen.value = false;
  bulkText.value = "";
}

function commitBulk() {
  if (bulkParsed.value.invalid.length > 0) return;
  rows.value.push(...castToRows(bulkParsed.value.cast));
  bulkOpen.value = false;
  bulkText.value = "";
}

// Empties the rows first so a failed reload leaves no stale cast behind.
function reloadCast(titleId: number) {
  rows.value = [];
  savedRows.value = [];
  void loadCast(titleId);
}

async function onSave() {
  const titleId = props.selectedTitleId;
  if (titleId === null || !canSave.value) return;
  const payload = validated.value.cast;
  const titleName = props.selectedTitleName;
  const savedSelection = selection;
  savingIds.value.add(titleId);
  saveError.value = "";
  try {
    await replaceCast(titleId, payload);
    // Another title may have been selected meanwhile; its rows must stay its own.
    if (props.selectedTitleId !== titleId) return;
    if (selection !== savedSelection) {
      // The load started on reselection may have read the cast from before the save.
      reloadCast(titleId);
      return;
    }
    // Show exactly what was stored: trimmed, with empty rows dropped.
    rows.value = castToRows(payload);
    savedRows.value = castToRows(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Shown even after switching away, or the failure would pass unnoticed.
    saveError.value =
      props.selectedTitleId === titleId
        ? `保存に失敗しました: ${message}`
        : `「${titleName}」の保存に失敗しました: ${message}`;
    // A failed request may still have been stored, after the reselection load read the cast.
    if (props.selectedTitleId === titleId && selection !== savedSelection) {
      reloadCast(titleId);
    }
  } finally {
    savingIds.value.delete(titleId);
  }
}
</script>

<template>
	<section class="admin-section">
		<h2 class="admin-section-title">
			<Mic2 :size="14" :stroke-width="2" />
			キャスト編集
		</h2>

		<div class="cast-header">
			<p class="selected-title">{{ selectedTitleName }}</p>
			<button
				class="btn btn--primary"
				type="button"
				:disabled="locked"
				@click="openBulk"
			>
				<ClipboardList :size="13" :stroke-width="2.5" />
				追加
			</button>
			<button
				class="btn btn--ghost"
				type="button"
				:disabled="locked || rows.length === 0"
				@click="clearAll"
			>
				<Trash2 :size="13" :stroke-width="2.5" />
				クリア
			</button>
		</div>

		<Modal v-model:open="bulkOpen" title="キャストを一括追加" size="md" :close-on-overlay="false" @close="cancelBulk">
			<textarea
				class="admin-form-textarea"
				v-model="bulkText"
				placeholder="声優名&#9;役名（1行1件、タブ区切り）"
				spellcheck="false"
				autofocus
			/>
			<p v-if="bulkParsed.invalid.length" class="form-message">
				{{ bulkParsed.invalid.join(", ") }}行目: 声優名と役名をタブ区切りで入力してください
			</p>
			<template #footer>
				<button class="btn btn--ghost" type="button" @click="cancelBulk">キャンセル</button>
				<button class="btn btn--primary" type="button" :disabled="locked || !bulkParsed.cast.length || bulkParsed.invalid.length > 0" @click="commitBulk">
					取り込む
				</button>
			</template>
		</Modal>

		<p v-if="castError" class="form-message" role="alert">
			キャストを読み込めませんでした: {{ castError.message }}
		</p>
		<div class="cast-rows">
			<CastEditorRow
				v-for="(row, i) in rows"
				:key="row.key"
				:actor-name="row.actor_name"
				:character-name="row.character_name"
				:disabled="locked"
				@update:actor-name="(v) => updateRow(i, 'actor_name', v)"
				@update:character-name="(v) => updateRow(i, 'character_name', v)"
				@remove="removeRow(i)"
			/>
		</div>
		<p v-if="validated.invalid.length" class="form-message">
			{{ validated.invalid.join(", ") }}行目: 声優名と役名の両方を入力してください
		</p>
		<p v-if="saveError" class="form-message" role="alert">{{ saveError }}</p>
		<div class="cast-footer">
			<button
				class="btn btn--ghost"
				type="button"
				:disabled="!dirty || saving"
				@click="onCancel"
			>
				<RotateCcw :size="13" :stroke-width="2.5" />
				キャンセル
			</button>
			<button
				class="btn btn--primary"
				type="button"
				:disabled="!canSave"
				@click="onSave"
			>
				<Save :size="13" :stroke-width="2.5" />
				保存
			</button>
		</div>
	</section>
</template>

<style scoped>
@import "../styles/admin-shared.css";

.cast-header {
	align-items: center;
	display: flex;
	flex-shrink: 0;
	gap: 0.5em;
	margin-bottom: 0.75em;
}

.selected-title {
	color: var(--text-muted);
	flex: 1;
	font-size: 0.85em;
	margin: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.cast-rows {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 0.2em;
	min-height: 0;
	overflow-y: auto;
	padding-right: 0.25em;
}

.cast-footer {
	display: flex;
	flex-shrink: 0;
	gap: 0.5em;
	justify-content: flex-end;
	margin-top: 0.75em;
}
</style>
