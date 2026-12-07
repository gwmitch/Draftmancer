<template>
	<header class="done-head">
		<h1>Draft finished</h1>
		<p>{{ app.deck.length }} in your deck · {{ app.sideboard.length }} in the sideboard</p>
	</header>
	<main class="done-body">
		<MobilePicks :cards="allPicks" />
		<div v-if="exportText" class="export">
			<label for="mobile-export">Select all and copy, then import in Arena</label>
			<textarea id="mobile-export" ref="exportField" readonly :value="exportText"></textarea>
		</div>
	</main>
	<footer class="done-foot">
		<button type="button" class="soft" @click="emit('lobby')">Lobby</button>
		<button type="button" class="primary" @click="copyForArena">{{ copied ? "Copied" : "Copy for Arena" }}</button>
	</footer>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { exportToMTGA } from "../../exportToMTGA";
import { useApp } from "./appContext";
import MobilePicks from "./MobilePicks.vue";

const emit = defineEmits<{ lobby: [] }>();
const app = useApp();

const allPicks = computed(() => [...app.deck, ...app.sideboard]);
const copied = ref(false);
const exportText = ref("");
const exportField = ref<HTMLTextAreaElement | null>(null);

async function copyForArena() {
	const text = exportToMTGA(app.deck, app.sideboard, app.language, app.lands, {
		preferredBasics: app.preferredBasics,
		sideboardBasics: app.sideboardBasics,
		full: true,
	});
	try {
		await navigator.clipboard.writeText(text);
		copied.value = true;
	} catch {
		// The clipboard API only exists on HTTPS pages. On a plain-HTTP server, show the list,
		// select it and try the older copy command; if that fails too, it can be copied by hand.
		exportText.value = text;
		await nextTick();
		exportField.value?.scrollIntoView({ block: "center" });
		exportField.value?.select();
		copied.value = document.execCommand("copy");
	}
}
</script>

<style scoped>
.done-head {
	padding: calc(16px + env(safe-area-inset-top)) 16px 12px;
	background: var(--panel);
}

.done-head h1 {
	margin: 0;
	font-size: 1.4rem;
	color: var(--strong);
}

.done-head p {
	margin: 4px 0 0;
	color: var(--muted);
}

.done-body {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
}

.export {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding: 0 16px 20px;
	color: var(--muted);
}

.export textarea {
	height: 180px;
	padding: 10px;
	border-radius: 8px;
	border: 1px solid var(--line);
	background: var(--raised);
	color: var(--strong);
	font-size: 14px;
}

.done-foot {
	display: flex;
	flex-direction: row;
	align-items: center;
	gap: 10px;
	padding: 10px 12px calc(14px + env(safe-area-inset-bottom));
	background: var(--panel);
}

.soft {
	flex: 1;
	height: 56px;
	border-radius: 12px;
	background: var(--line);
	font-weight: 700;
}

.primary {
	flex: 1.5;
}
</style>
