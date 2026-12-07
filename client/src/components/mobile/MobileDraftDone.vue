<template>
	<header class="done-head">
		<h1 class="section-title">Draft finished</h1>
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
		<button type="button" class="btn big" @click="emit('lobby')">Lobby</button>
		<button type="button" class="btn big confirm" @click="copyForArena">
			{{ copied ? "Copied" : "Copy for Arena" }}
		</button>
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
	padding: calc(12px + env(safe-area-inset-top)) 14px 10px;
	background: var(--panel);
	border-bottom: 1px solid var(--rule);
}

.done-head h1 {
	font-size: 1.5rem;
}

.done-head p {
	margin: 2px 0 0;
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
	padding: 0 14px 20px;
	color: var(--muted);
}

.export textarea {
	height: 180px;
	padding: 8px;
	border: 1px solid var(--line);
	border-radius: 4px;
	background: #555;
	color: var(--text);
	font-size: 14px;
}

.done-foot {
	display: flex;
	flex-direction: row;
	align-items: center;
	gap: 10px;
	padding: 10px 12px calc(12px + env(safe-area-inset-bottom));
	background: var(--panel);
	border-top: 1px solid var(--rule);
}

.done-foot .btn {
	flex: 1;
}

.done-foot .confirm {
	flex: 1.5;
}
</style>
