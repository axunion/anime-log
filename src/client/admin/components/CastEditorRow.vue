<script setup lang="ts">
import { X } from "@lucide/vue";

defineProps<{
  actorName: string;
  characterName: string;
  disabled: boolean;
}>();

const emit = defineEmits<{
  "update:actorName": [value: string];
  "update:characterName": [value: string];
  remove: [];
}>();
</script>

<template>
	<div class="cast-row">
		<input
			class="admin-form-input cast-row-input cast-row-input--actor"
			type="text"
			placeholder="声優名"
			:value="actorName"
			:disabled="disabled"
			@input="emit('update:actorName', ($event.target as HTMLInputElement).value)"
		/>
		<input
			class="admin-form-input cast-row-input cast-row-input--character"
			type="text"
			placeholder="役名"
			:value="characterName"
			:disabled="disabled"
			@input="emit('update:characterName', ($event.target as HTMLInputElement).value)"
		/>
		<button class="btn-remove-row" type="button" :disabled="disabled" @click="$emit('remove')">
			<X :size="14" :stroke-width="2" />
		</button>
	</div>
</template>

<style scoped>
@import "../styles/admin-shared.css";

.cast-row {
	align-items: center;
	display: flex;
	gap: 0.5em;
}

/* cast inputs are more compact than the standard admin form input */
.cast-row-input {
	background: transparent;
	border-color: transparent;
	padding: 0.1em 0.5em;
}

.cast-row-input:focus {
	border-color: var(--focus-ring);
	box-shadow: 0 0 0 3px var(--focus-glow);
}

.cast-row-input--actor {
	flex: 0 0 96px;
}

.cast-row-input--character {
	flex: 1 1 auto;
}

.btn-remove-row {
	align-items: center;
	background: none;
	border: none;
	color: var(--text-subtle);
	cursor: pointer;
	display: flex;
	flex: 0 0 20px;
	justify-content: center;
	padding: 0;
	transition: color var(--dur-fast) var(--ease-out);
}

.btn-remove-row:disabled {
	cursor: default;
	opacity: 0.4;
}

.btn-remove-row:hover:not(:disabled) {
	color: var(--contrast-color);
}
</style>
