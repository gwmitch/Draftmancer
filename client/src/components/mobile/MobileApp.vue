<template>
	<div class="mobile-app">
		<div v-if="!app.socketConnected" class="connection-banner" role="status">Reconnecting to the server…</div>
		<MobileDraft v-if="screen === 'draft'" />
		<MobileDraftDone v-else-if="screen === 'done'" @lobby="showLobbyAfterDraft = true" />
		<section v-else-if="screen === 'unsupported'" class="unsupported">
			<h1>Not on phones yet</h1>
			<p>This game mode only has the desktop layout for now. It works on a phone too, just smaller.</p>
			<button type="button" class="primary" @click="app.setLayout('desktop')">Use the desktop layout</button>
		</section>
		<MobileLobby v-else />
	</div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useApp } from "./appContext";
import MobileLobby from "./MobileLobby.vue";
import MobileDraft from "./MobileDraft.vue";
import MobileDraftDone from "./MobileDraftDone.vue";

const app = useApp();
const showLobbyAfterDraft = ref(false);

// Which screen to show follows App's game state; the phone layout has no navigation of its own.
const screen = computed<"lobby" | "draft" | "done" | "unsupported">(() => {
	const states = app.GameState;
	switch (app.gameState) {
		case states.Picking:
		case states.Waiting:
		case states.Reviewing:
			return "draft";
		case states.Brewing:
			return showLobbyAfterDraft.value ? "lobby" : "done";
		case states.None:
			return "lobby";
		default:
			return "unsupported";
	}
});

watch(
	() => app.gameState,
	() => (showLobbyAfterDraft.value = false)
);
</script>

<style scoped>
.mobile-app {
	--bg: #202020;
	--panel: #282828;
	--raised: #2c2c2c;
	--line: #3a3a3a;
	--text: #dddddd;
	--strong: #f2f2f2;
	--muted: #a8a8a8;
	--green: #2fb344;
	--amber: #e0a100;
	--red: #ff5a4f;
	--blue: #3e78b5;

	position: fixed;
	inset: 0;
	z-index: 10;
	display: flex;
	flex-direction: column;
	background: var(--bg);
	color: var(--text);
	font-family: Raleway, "Helvetica Neue", Helvetica, Arial, sans-serif;
	-webkit-tap-highlight-color: transparent;
}

/* Undo the desktop layout's global footer and label rules (css/app.css, css/style.css).
   Footers here also set flex-direction themselves: app.css turns footers into columns below 600px. */
.mobile-app :deep(footer) {
	margin: 0;
	justify-content: normal;
}

.mobile-app :deep(label) {
	margin: 0;
}

.mobile-app :deep(button) {
	font: inherit;
	border: 0;
	color: inherit;
	cursor: pointer;
	touch-action: manipulation;
}

.mobile-app :deep(.primary) {
	height: 56px;
	border-radius: 12px;
	background: var(--blue);
	color: #fff;
	font-weight: 800;
	font-size: 1.05rem;
}

.connection-banner {
	padding: calc(6px + env(safe-area-inset-top)) 12px 6px;
	background: var(--amber);
	color: #1a1a1a;
	font-weight: 700;
	text-align: center;
}

.unsupported {
	display: flex;
	flex-direction: column;
	gap: 16px;
	padding: 48px 20px;
}

.unsupported h1 {
	margin: 0;
	font-size: 1.6rem;
	color: var(--strong);
}

.unsupported p {
	margin: 0;
	line-height: 1.45;
	color: var(--muted);
}
</style>
