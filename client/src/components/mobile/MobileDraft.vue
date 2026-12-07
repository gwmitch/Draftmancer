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
			<div
				ref="deckEl"
				class="deck"
				@pointerdown="onDeckDown"
				@pointerup="onDeckUp"
				@pointercancel="onDeckCancel"
			>
				<div
					v-for="(card, index) in packCards"
					:key="card.uniqueID"
					class="card"
					:class="{ selected: isSelected(card), burning: isBurning(card) }"
					:style="cardStyle(index)"
				>
					<div class="card-fallback">{{ card.name }}</div>
					<img :src="cardImage(card, app.language)" :alt="card.name" decoding="async" draggable="false" />
					<span v-if="isSelected(card)" class="tag pick-tag">✓ Selected</span>
					<span v-else-if="isBurning(card)" class="tag burn-tag">Burn</span>
				</div>
			</div>
			<div class="order-row">
				<button type="button" class="soft" :disabled="!centerCard" @click="sendTo('front')">« To front</button>
				<span class="position">{{ packCards.length ? center + 1 : 0 }} / {{ packCards.length }}</span>
				<button v-if="needsBurn" type="button" class="soft burn" :disabled="!centerCard" @click="toggleBurn">
					Burn
				</button>
				<button type="button" class="soft" :disabled="!centerCard" @click="sendTo('back')">To back »</button>
			</div>
			<div
				class="strip"
				aria-label="Slide to browse the pack"
				@pointerdown="onStripDown"
				@pointermove="onStripMove"
				@pointerup="scrubbing = false"
				@pointercancel="scrubbing = false"
			>
				<div
					v-for="(card, index) in packCards"
					:key="card.uniqueID"
					class="tick"
					:class="{ center: index === center, selected: isSelected(card) }"
					:style="{ background: colorOf(card) }"
				></div>
			</div>
		</section>

		<section class="view picks-view" :class="{ hidden: !showingPicks }" aria-label="Your picks">
			<p v-if="statusMessage" class="status">{{ statusMessage }}</p>
			<MobilePicks :cards="picks" :hint="peeking ? 'Let go to return' : ''" />
		</section>
	</div>

	<footer class="thumb">
		<div class="tabs">
			<button type="button" class="tab" :class="{ on: !showingPicks }" @click="showPack">
				Pack {{ packCards.length }}
			</button>
			<button
				type="button"
				class="tab"
				:class="{ on: showingPicks }"
				@pointerdown="onPicksDown"
				@pointerup="onPicksUp"
				@pointercancel="onPicksUp"
				@contextmenu.prevent
			>
				Picks {{ picks.length }}
			</button>
		</div>
		<button type="button" class="pick-button" :class="{ ready: pickReady }" @click="pick">{{ pickLabel }}</button>
	</footer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { UniqueCard, UniqueCardID } from "@/CardTypes";
import { PassingOrder } from "../../common";
import { cardImage, colorGroup, useApp } from "./appContext";
import MobilePicks from "./MobilePicks.vue";

const app = useApp();

const GroupColors: Record<string, string> = {
	W: "#e8dfc4",
	U: "#3e78b5",
	B: "#4a4148",
	R: "#c4553b",
	G: "#3f7d4a",
	M: "#c9a646",
	C: "#9aa0a6",
};
const colorOf = (card: UniqueCard) => GroupColors[colorGroup(card)];

// ---- The pack, in the player's own order ----------------------------------------------------------------------
const booster = computed(() => app.draftState?.booster ?? []);
const order = ref<UniqueCardID[]>([]);
const center = ref(0);

// Keep the player's order for cards still in the pack; a new pack starts in the server's order.
watch(
	booster,
	(cards) => {
		const ids = cards.map((c) => c.uniqueID);
		const kept = order.value.filter((id) => ids.includes(id));
		if (kept.length === 0) center.value = 0;
		order.value = kept.concat(ids.filter((id) => !kept.includes(id)));
		center.value = Math.min(center.value, Math.max(0, order.value.length - 1));
	},
	{ immediate: true }
);

const packCards = computed(() => {
	const byID = new Map(booster.value.map((c) => [c.uniqueID, c]));
	return order.value.map((id) => byID.get(id)).filter((c): c is UniqueCard => c !== undefined);
});
const centerCard = computed(() => packCards.value[center.value]);

function goTo(index: number) {
	center.value = Math.max(0, Math.min(packCards.value.length - 1, index));
}

// The middle card is big; the others tilt and fall away to the sides. Only transform and opacity change.
function cardStyle(index: number) {
	const offset = index - center.value;
	const distance = Math.abs(offset);
	const side = Math.sign(offset);
	const x = distance === 0 ? 0 : side * (57 + (distance - 1) * 13); // % of the card's width
	const y = distance * distance * 16 - (isSelected(packCards.value[index]) ? 14 : 0);
	const scale = distance === 0 ? 1 : 0.8 - 0.07 * (distance - 1);
	return {
		transform: `translate(${x}%, ${y}px) rotate(${offset * 7}deg) scale(${scale})`,
		opacity: distance > 3 ? 0 : 1 - distance * 0.16,
		zIndex: 50 - distance,
	};
}

function sendTo(end: "front" | "back") {
	const card = centerCard.value;
	if (!card) return;
	const rest = order.value.filter((id) => id !== card.uniqueID);
	if (end === "front") {
		order.value = [card.uniqueID, ...rest];
		goTo(center.value + 1); // the next card slides into the middle
	} else order.value = [...rest, card.uniqueID];
}

// ---- Selecting, burning and picking: App's own methods, so the rules match the desktop layout ---------------
const isSelected = (card: UniqueCard | undefined) => !!card && app.selectedCards.includes(card.uniqueID);
const isBurning = (card: UniqueCard | undefined) => !!card && app.burningCards.includes(card.uniqueID);
const needsBurn = computed(() => app.cardsToBurnThisRound > 0);

function toggleSelect(card: UniqueCard) {
	if (isSelected(card)) app.selectedCards = app.selectedCards.filter((id) => id !== card.uniqueID);
	else app.selectCard(null, card);
}

function toggleBurn() {
	const card = centerCard.value;
	if (!card) return;
	if (isBurning(card)) app.restoreCard(null, card);
	else app.burnCard(new Event("burn"), card);
}

const picking = computed(() => app.gameState === app.GameState.Picking && packCards.value.length > 0);
const missingPicks = computed(() => app.cardsToPick - app.selectedCards.length);
const pickReady = computed(() => picking.value && missingPicks.value === 0 && !app.pickInFlight);
const pickLabel = computed(() => {
	if (!picking.value) return "Waiting…";
	if (missingPicks.value > 0) return app.cardsToPick === 1 ? "Tap a card" : `Select ${missingPicks.value} more`;
	if (app.cardsToPick === 1) {
		const card = booster.value.find((c) => c.uniqueID === app.selectedCards[0]);
		return `Pick ${card?.name ?? ""}`;
	}
	return `Pick ${app.cardsToPick} cards`;
});

function pick() {
	if (pickReady.value) app.pickCard();
}

// ---- Touch: tap the middle card to select, tap a side card or swipe to step ----------------------------------
const deckEl = ref<HTMLElement | null>(null);
let pressStart: { x: number; y: number } | null = null;

function onDeckDown(event: PointerEvent) {
	pressStart = { x: event.clientX, y: event.clientY };
}

function onDeckCancel() {
	pressStart = null;
}

function onDeckUp(event: PointerEvent) {
	if (!pressStart || !deckEl.value) return;
	const dx = event.clientX - pressStart.x;
	const dy = event.clientY - pressStart.y;
	const startX = pressStart.x;
	pressStart = null;

	if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
		goTo(center.value + (dx < 0 ? 1 : -1));
		return;
	}
	if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;

	const rect = deckEl.value.getBoundingClientRect();
	const cardHalfWidth = (deckEl.value.querySelector<HTMLElement>(".card")?.offsetWidth ?? 260) / 2;
	const fromMiddle = startX - (rect.left + rect.width / 2);
	if (Math.abs(fromMiddle) > cardHalfWidth) goTo(center.value + Math.sign(fromMiddle));
	else if (centerCard.value) toggleSelect(centerCard.value);
}

// ---- Thumb strip: the bar under the thumb is the card in the middle ------------------------------------------
const scrubbing = ref(false);

function scrubTo(event: PointerEvent) {
	const strip = event.currentTarget as HTMLElement;
	const rect = strip.getBoundingClientRect();
	const padding = 10;
	const fraction = (event.clientX - rect.left - padding) / (rect.width - 2 * padding);
	const index = Math.floor(fraction * packCards.value.length);
	if (index !== center.value) goTo(index);
}

function onStripDown(event: PointerEvent) {
	scrubbing.value = true;
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	scrubTo(event);
}

function onStripMove(event: PointerEvent) {
	if (scrubbing.value) scrubTo(event);
}

// ---- Pack / Picks: tap switches, holding Picks peeks until you let go ----------------------------------------
const view = ref<"pack" | "picks">("pack");
const peeking = ref(false);
let peekTimer: ReturnType<typeof setTimeout> | null = null;

const waiting = computed(() => app.gameState !== app.GameState.Picking || packCards.value.length === 0);
const showingPicks = computed(() => view.value === "picks" || peeking.value || waiting.value);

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

const statusMessage = computed(() => {
	if (app.gameState === app.GameState.Reviewing) return "Review phase: look over your picks.";
	if (waiting.value) return "Waiting for the next pack…";
	return "";
});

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
	return waitingPacks > 0
		? `${direction} · ${waitingPacks} ${waitingPacks === 1 ? "pack" : "packs"} queued`
		: direction;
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
const timerColor = computed(() => (app.pickTimer <= 5 ? "#ff5a4f" : app.pickTimer <= 10 ? "#e0a100" : "#6fbf73"));
</script>

<style scoped>
.draft-head {
	padding: calc(10px + env(safe-area-inset-top)) 16px 10px;
	background: var(--panel);
}

.head-row {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	min-height: 28px;
}

.where {
	font-weight: 700;
	color: var(--strong);
}

.passing {
	font-size: 0.75rem;
	color: var(--muted);
}

.seconds {
	font-size: 1.4rem;
	font-weight: 800;
	font-variant-numeric: tabular-nums;
}

.timer-track {
	margin-top: 8px;
	height: 8px;
	border-radius: 4px;
	background: var(--line);
	overflow: hidden;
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

.deck {
	--card-w: min(74vw, 340px, 44dvh);
	flex: 1;
	position: relative;
	overflow: hidden;
	touch-action: none;
	user-select: none;
	-webkit-user-select: none;
}

.card {
	position: absolute;
	left: 50%;
	top: 26px;
	width: var(--card-w);
	aspect-ratio: 488 / 680;
	margin-left: calc(var(--card-w) / -2);
	border-radius: 4.75% / 3.5%;
	background: #151515;
	box-shadow: 0 10px 26px rgba(0, 0, 0, 0.55);
	transition:
		transform 150ms cubic-bezier(0.2, 0.8, 0.2, 1),
		opacity 150ms;
	will-change: transform;
	pointer-events: none;
}

.card img {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	border-radius: inherit;
}

.card-fallback {
	padding: 12px;
	font-weight: 700;
	color: var(--muted);
}

.card.selected {
	box-shadow:
		0 0 0 5px var(--green),
		0 0 28px 6px rgba(47, 179, 68, 0.45),
		0 16px 34px rgba(0, 0, 0, 0.6);
}

.card.burning {
	box-shadow: 0 0 0 5px var(--red);
}

.card.burning img {
	filter: grayscale(0.7) brightness(0.7);
}

.tag {
	position: absolute;
	top: -12px;
	left: 50%;
	transform: translateX(-50%);
	padding: 4px 10px;
	border-radius: 11px;
	color: #fff;
	font-size: 0.75rem;
	font-weight: 800;
	letter-spacing: 0.5px;
	text-transform: uppercase;
	white-space: nowrap;
}

.pick-tag {
	background: var(--green);
}

.burn-tag {
	background: var(--red);
}

.order-row {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 6px 12px 8px;
}

.soft {
	flex: 1;
	height: 44px;
	border-radius: 10px;
	background: var(--raised);
	font-weight: 700;
}

.soft:active {
	background: var(--line);
}

.soft:disabled {
	opacity: 0.4;
}

.soft.burn {
	flex: 0.7;
	color: var(--red);
}

.position {
	width: 64px;
	text-align: center;
	font-size: 0.85rem;
	color: #bbb;
	font-variant-numeric: tabular-nums;
}

.strip {
	margin: 0 12px;
	height: 56px;
	padding: 8px 10px;
	border-radius: 12px;
	background: var(--raised);
	display: flex;
	align-items: flex-end;
	gap: 3px;
	touch-action: none;
}

.tick {
	flex: 1;
	height: 22px;
	border-radius: 3px;
	transition: height 90ms;
}

.tick.center {
	height: 40px;
}

.tick.selected {
	box-shadow: 0 0 0 3px var(--green);
}

.picks-view {
	overflow-y: auto;
	background: var(--bg);
}

.status {
	margin: 12px 16px 0;
	padding: 10px 12px;
	border-radius: 10px;
	background: var(--raised);
	color: var(--amber);
	font-weight: 700;
}

.thumb {
	display: flex;
	flex-direction: row;
	align-items: center;
	gap: 10px;
	padding: 10px 12px calc(14px + env(safe-area-inset-bottom));
	background: var(--panel);
}

.tabs {
	flex: 1;
	display: flex;
	gap: 4px;
	padding: 4px;
	border-radius: 12px;
	background: #1b1b1b;
}

.tab {
	flex: 1;
	height: 48px;
	border-radius: 9px;
	background: transparent;
	color: var(--muted);
	font-weight: 700;
	white-space: nowrap;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.tab.on {
	background: var(--line);
	color: #fff;
}

.pick-button {
	flex: 1.15;
	min-width: 0;
	height: 56px;
	padding: 0 10px;
	border-radius: 12px;
	background: var(--line);
	color: #8f8f8f;
	font-weight: 800;
	line-height: 1.15;
}

.pick-button.ready {
	background: var(--green);
	color: #fff;
}
</style>
