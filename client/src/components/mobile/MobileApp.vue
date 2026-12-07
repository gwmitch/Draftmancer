<template>
	<div class="mobile-app">
		<div v-if="!app.socketConnected" class="connection-banner" role="status">Reconnecting to the server</div>
		<MobileDraft v-if="screen === 'draft'" />
		<MobileDraftDone v-else-if="screen === 'done'" @lobby="showLobbyAfterDraft = true" />
		<section v-else-if="screen === 'unsupported'" class="unsupported">
			<h1>Not on phones yet</h1>
			<p>This game mode only has the desktop layout for now. It works on a phone too, just smaller.</p>
			<button type="button" class="btn big confirm" @click="app.setLayout('desktop')">
				Use the desktop layout
			</button>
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
/* Colours, buttons and headings follow the desktop layout (css/app.css), sized up for thumbs. */
.mobile-app {
	--bg: #202020;
	--panel: #282828;
	--raised: #333;
	--control: #444;
	--rule: #383838;
	--line: #888;
	--text: #ddd;
	--strong: #fff;
	--muted: #aaa;
	--blue: #3085d6;
	--link: #518ae6;
	--green: rgb(3, 139, 6);
	--amber: #e0a100;
	--red: #d9534f;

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
:where(.mobile-app) :deep(footer) {
	margin: 0;
	justify-content: normal;
}

:where(.mobile-app) :deep(label) {
	margin: 0;
}

:where(.mobile-app) :deep(button) {
	font: inherit;
	border: 0;
	color: inherit;
	background: none;
	padding: 0;
	cursor: pointer;
	touch-action: manipulation;
}

/* The desktop button: square-ish, hairline border, a slight bevel, small tracked capitals. */
:where(.mobile-app) :deep(.btn) {
	min-width: 0;
	height: 44px;
	padding: 0 12px;
	border: 1px solid var(--line);
	border-radius: 4px;
	background: var(--control);
	color: var(--text);
	font-size: 13px;
	font-weight: 600;
	letter-spacing: 0.1rem;
	text-transform: uppercase;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	box-shadow:
		inset 2px 2px 8px -3px #888,
		inset -2px -2px 8px -3px #000;
}

:where(.mobile-app) :deep(.btn:active:not(:disabled)),
:where(.mobile-app) :deep(.btn.on) {
	color: var(--strong);
	border-color: #bbb;
	box-shadow:
		inset 2px 2px 8px -3px #000,
		inset -2px -2px 8px -3px #888;
}

:where(.mobile-app) :deep(.btn:active:not(:disabled)) {
	transform: translateY(1px);
}

:where(.mobile-app) :deep(.btn:disabled) {
	color: #666;
}

:where(.mobile-app) :deep(.btn.big) {
	height: 54px;
	font-size: 15px;
}

:where(.mobile-app) :deep(.btn.confirm) {
	background: var(--blue);
	color: var(--strong);
	text-shadow: 0 0 2px #000;
}

:where(.mobile-app) :deep(.btn.confirm.idle) {
	background: rgb(0, 36, 83);
	color: rgb(139, 139, 139);
	text-shadow: none;
}

:where(.mobile-app) :deep(.btn.stop) {
	background: darkred;
}

/* Section titles: small capitals, no box, as on the desktop. */
:where(.mobile-app) :deep(.section-title) {
	margin: 0;
	font-size: 1.3rem;
	font-weight: 700;
	font-variant: small-caps;
	color: var(--text);
}

:where(.mobile-app) :deep(.field) {
	height: 44px;
	padding: 0 10px;
	border: 1px solid var(--line);
	border-radius: 4px;
	background: #555;
	color: var(--text);
	font: inherit;
	font-size: 16px; /* 16px stops iOS from zooming in on focus */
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
	font-variant: small-caps;
	color: var(--text);
}

.unsupported p {
	margin: 0;
	line-height: 1.45;
	color: var(--muted);
}
</style>
