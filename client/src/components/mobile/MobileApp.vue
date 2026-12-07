<template>
	<div class="mobile-app">
		<div v-if="!app.socketConnected" class="connection-banner" role="status">Reconnecting to the server</div>
		<MobileDeck v-if="app.gameState === app.GameState.Brewing" />
		<MobileDraft v-else />
	</div>
</template>

<script setup lang="ts">
// The phone layout. App.vue shows it instead of the desktop layout while drafting and for the resulting deck
// (see App.ts, mobileLayout); it reads App's state and calls App's methods through useApp().
import { onMounted, onUnmounted } from "vue";
import { useApp } from "./appContext";
import MobileDraft from "./MobileDraft.vue";
import MobileDeck from "./MobileDeck.vue";

const app = useApp();

// A phone freezes the page while it is in the background, and its connection is often gone when it comes back,
// but the socket can take up to the ping timeout (about 45 s) to notice, while the pick timer keeps running.
// So after a few seconds away, reconnect right away: the server puts us back in the draft (rejoinDraft).
// Closing the engine makes the socket reconnect on its own, as after any dropped connection.
const ReconnectAfterMs = 5000;
let hiddenSince = 0;

function onVisibilityChange() {
	if (document.visibilityState === "hidden") {
		hiddenSince = Date.now();
		return;
	}
	if (hiddenSince === 0 || Date.now() - hiddenSince < ReconnectAfterMs) return;
	hiddenSince = 0;
	// If the socket already knows it is disconnected, it is reconnecting by itself.
	if (app.socket.connected) app.socket.io.engine?.close();
}

onMounted(() => document.addEventListener("visibilitychange", onVisibilityChange));
onUnmounted(() => document.removeEventListener("visibilitychange", onVisibilityChange));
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
</style>
