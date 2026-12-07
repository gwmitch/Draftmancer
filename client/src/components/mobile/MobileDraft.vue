<template>
	<header class="draft-head">
		<div class="head-row">
			<span class="where">Pack {{ packNumber }} · Pick {{ pickNumber }}</span>
			<span class="passing">{{ passingLabel }}</span>
			<span v-if="timerRunning" class="seconds" :style="{ color: timerColor }">{{ app.pickTimer }}s</span>
		</div>
		<div v-if="timerRunning" class="timer-track">
			<div
				class="timer-fill"
				:style="{ transform: `scaleX(${timerFraction})`, backgroundColor: timerColor }"
			></div>
		</div>
	</header>

	<div class="views">
		<!-- Both views stay mounted: switching is a visibility flip, so images stay decoded and nothing re-renders. -->
		<section class="view pack-view" :class="{ hidden: showingPicks }" aria-label="Current pack">
			<MobilePack :waiting="waiting && !reviewing" />
		</section>

		<section class="view picks-view" :class="{ hidden: !showingPicks }" aria-label="Your picks">
			<p v-if="statusMessage" class="status">{{ statusMessage }}</p>
			<MobilePicks :cards="picks" :hint="peeking ? 'Let go to return' : ''" />
			<button type="button" class="link" @click="app.setLayout('desktop')">Use the desktop layout</button>
		</section>
	</div>

	<footer class="thumb">
		<div class="tabs">
			<button type="button" class="btn tab" :class="{ on: !showingPicks }" @click="showPack">
				<span>Pack</span>
				<span class="tab-count">{{ booster.length }}</span>
			</button>
			<button
				type="button"
				class="btn tab"
				:class="{ on: showingPicks }"
				@pointerdown="onPicksDown"
				@pointerup="onPicksUp"
				@pointercancel="onPicksUp"
				@contextmenu.prevent
			>
				<span>Picks</span>
				<span class="tab-count">{{ picks.length }}</span>
			</button>
		</div>
		<button type="button" class="btn big confirm pick-button" :class="{ idle: !pickReady }" @click="pick">
			<span>{{ pickLabel.action }}</span>
			<span v-if="pickLabel.card" class="pick-card">{{ pickLabel.card }}</span>
		</button>
	</footer>
</template>
<script setup lang="ts">
// The draft screen: where you are and the timer on top, the pack or your picks in the middle,
// and under your thumb the Pack/Picks switch and the Pick button.
import { computed, ref, watch } from "vue";
import { PassingOrder } from "../../common";
import { useApp } from "./appContext";
import MobilePack from "./MobilePack.vue";
import MobilePicks from "./MobilePicks.vue";

const app = useApp();
const booster = computed(() => app.draftState?.booster ?? []);

// ---- Picking ------------------------------------------------------------------------------------------------------
const picking = computed(() => app.gameState === app.GameState.Picking && booster.value.length > 0);
const missingPicks = computed(() => app.cardsToPick - app.selectedCards.length);
const pickReady = computed(() => picking.value && missingPicks.value === 0 && !app.pickInFlight);
// The action on the first line; the card's name, which can be long, on its own line below.
const pickLabel = computed((): { action: string; card?: string } => {
	if (!picking.value) return { action: "Waiting" };
	// Worded like the desktop layout's draft screen.
	if (app.cardsToPick === 1) {
		if (missingPicks.value > 0) return { action: "Pick a card" };
		const card = booster.value.find((c) => c.uniqueID === app.selectedCards[0]);
		return { action: "Confirm Pick", card: card?.name };
	}
	if (missingPicks.value > 0)
		return { action: `Pick ${app.cardsToPick} cards (${app.selectedCards.length}/${app.cardsToPick})` };
	return { action: "Confirm Pick" };
});

function pick() {
	if (pickReady.value) app.pickCard();
}

// ---- Pack / Picks: tap switches, holding Picks peeks until you let go ----------------------------------------
const view = ref<"pack" | "picks">("pack");
const peeking = ref(false);
let peekTimer: ReturnType<typeof setTimeout> | null = null;

// Between packs the pack view stays put and says so: with bots the next pack often arrives within
// a fraction of a second, and switching views for that would flash the picks on screen.
const waiting = computed(() => app.gameState !== app.GameState.Picking || booster.value.length === 0);
const reviewing = computed(() => app.gameState === app.GameState.Reviewing);
const showingPicks = computed(() => view.value === "picks" || peeking.value || reviewing.value);

function showPack() {
	view.value = "pack";
	peeking.value = false;
}

function onPicksDown(event: PointerEvent) {
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	peekTimer = setTimeout(() => {
		peekTimer = null;
		peeking.value = true;
	}, 220);
}

function onPicksUp() {
	if (peekTimer) {
		clearTimeout(peekTimer);
		peekTimer = null;
		view.value = view.value === "picks" ? "pack" : "picks";
	} else peeking.value = false;
}

// A new pack brings you back to it.
watch(
	() => app.draftState?.pickNumber,
	() => showPack()
);

const picks = computed(() => [...app.deck, ...app.sideboard]);

const statusMessage = computed(() => (reviewing.value ? "Review Phase" : ""));

// ---- Header: where we are and the countdown ----------------------------------------------------------------
const packNumber = computed(() => (app.draftState?.boosterNumber ?? 0) + 1);
const pickNumber = computed(() => (app.draftState?.pickNumber ?? 0) + 1);
const passingLabel = computed(() => {
	const waitingPacks = (app.draftState?.boosterCount ?? 0) - 1;
	const direction =
		app.passingOrder === PassingOrder.Left
			? "passing left"
			: app.passingOrder === PassingOrder.Right
				? "passing right"
				: "";
	return waitingPacks > 0 ? `${direction} · ${waitingPacks} queued` : direction;
});

// The server sends the seconds left once a second; the bar eases between ticks with a 1 s CSS transition.
// Its full length is the longest time seen for this pick (the server shortens the timer as packs shrink).
const timerRunning = computed(() => app.pickTimer >= 0 && app.maxTimer > 0 && picking.value);
const timerLength = ref(1);
watch(
	() => app.pickTimer,
	(seconds) => {
		if (seconds > timerLength.value) timerLength.value = seconds;
	}
);
watch(
	() => app.draftState?.pickNumber,
	() => (timerLength.value = Math.max(1, app.pickTimer))
);
const timerFraction = computed(() => Math.max(0, (app.pickTimer - 1) / timerLength.value));
// The desktop timer's blue, turning amber then red in the last seconds.
const timerColor = computed(() => (app.pickTimer <= 5 ? "#d9534f" : app.pickTimer <= 10 ? "#e0a100" : "#518ae6"));
</script>

<style scoped>
.draft-head {
	padding: calc(8px + env(safe-area-inset-top)) 14px 0;
	background: var(--panel);
	border-bottom: 1px solid var(--rule);
}

.head-row {
	display: flex;
	align-items: baseline;
	gap: 10px;
	min-height: 30px;
}

.where {
	flex: none;
	font-weight: 700;
	font-variant: small-caps;
	font-size: 1.15rem;
	color: var(--strong);
}

/* The least important line gives way first on narrow screens. */
.passing {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 0.8rem;
	color: var(--muted);
}

.seconds {
	flex: none;
	margin-left: auto;
	font-size: 1.4rem;
	font-weight: 700;
	font-variant-numeric: tabular-nums;
}

/* Like the desktop's line timer: a thin bar along the bottom edge of the header. */
.timer-track {
	margin: 6px -14px 0;
	height: 5px;
	background: var(--rule);
}

.timer-fill {
	height: 100%;
	transform-origin: left center;
	transition:
		transform 1s linear,
		background-color 0.3s;
}

.views {
	flex: 1;
	position: relative;
	min-height: 0;
}

.view {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
}

.view.hidden {
	visibility: hidden;
}

.picks-view {
	overflow-y: auto;
	background: var(--bg);
}

.link {
	display: block;
	margin: 0 auto 20px;
	padding: 12px;
	color: var(--link);
}

.status {
	margin: 12px 16px 0;
	padding-bottom: 10px;
	border-bottom: 1px solid var(--rule);
	color: var(--amber);
	font-weight: 700;
}

.thumb {
	display: flex;
	flex-direction: row;
	align-items: center;
	gap: 10px;
	padding: 10px 12px calc(12px + env(safe-area-inset-bottom));
	background: var(--panel);
	border-top: 1px solid var(--rule);
}

/* Pack and Picks read as one switch: two joined buttons, the current one pressed in. */
.tabs {
	flex: 1;
	min-width: 0;
	display: flex;
}

.tab {
	flex: 1;
	height: 54px;
	padding: 0 4px;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	line-height: 1.2;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.tab:first-child {
	border-radius: 4px 0 0 4px;
}

.tab:last-child {
	border-left: 0;
	border-radius: 0 4px 4px 0;
}

.tabs .tab.on {
	background: #383838;
}

.tab-count {
	font-size: 12px;
	letter-spacing: 0;
	color: var(--muted);
}

.pick-button {
	flex: 1.25;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	line-height: 1.2;
}

.pick-card {
	max-width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	font-size: 12px;
	letter-spacing: 0.02rem;
	text-transform: none;
}
</style>
