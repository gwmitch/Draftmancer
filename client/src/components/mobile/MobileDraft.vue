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
				:class="{ live: dragging || moving, grid: gridView, waiting }"
				:style="{ '--k': cardScale }"
				@pointerdown="onDeckDown"
				@pointermove="onDeckMove"
				@pointerup="onDeckUp"
				@pointercancel="onDeckCancel"
			>
				<p v-if="waiting && !reviewing" class="pack-waiting">Waiting for the next pack</p>
				<div
					v-for="(card, index) in packCards"
					:key="card.uniqueID"
					class="card"
					:class="{ selected: isSelected(card), burning: isBurning(card), current: index === center }"
					:style="cardStyle(index)"
				>
					<div class="card-fallback">{{ card.name }}</div>
					<img :src="cardImage(card, app.language)" :alt="card.name" decoding="async" draggable="false" />
					<span v-if="isBurning(card)" class="burn-tag">Burn</span>
				</div>
			</div>
			<label class="zoom-row">
				<span class="zoom-icon one" aria-hidden="true"></span>
				<input
					v-model.number="zoom"
					type="range"
					min="0"
					max="2"
					step="1"
					aria-label="Card size: slide right to see more of the pack"
				/>
				<span class="zoom-icon grid-icon" aria-hidden="true"></span>
			</label>
			<div class="order-row">
				<button type="button" class="btn" :disabled="!centerCard" @click="sendTo('front')">To front</button>
				<span class="position">{{ packCards.length ? center + 1 : 0 }} / {{ packCards.length }}</span>
				<button v-if="needsBurn" type="button" class="btn stop" :disabled="!centerCard" @click="toggleBurn">
					Burn
				</button>
				<button type="button" class="btn" :disabled="!centerCard" @click="sendTo('back')">To back</button>
			</div>
		</section>

		<section class="view picks-view" :class="{ hidden: !showingPicks }" aria-label="Your picks">
			<p v-if="statusMessage" class="status">{{ statusMessage }}</p>
			<MobilePicks :cards="picks" :hint="peeking ? 'Let go to return' : ''" />
		</section>
	</div>

	<footer class="thumb">
		<div class="tabs">
			<button type="button" class="btn tab" :class="{ on: !showingPicks }" @click="showPack">
				<span>Pack</span>
				<span class="tab-count">{{ packCards.length }}</span>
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { UniqueCard, UniqueCardID } from "@/CardTypes";
import { PassingOrder } from "../../common";
import { cardImage, useApp } from "./appContext";
import MobilePicks from "./MobilePicks.vue";

const app = useApp();

// ---- The pack, in the player's own order ----------------------------------------------------------------------
const booster = computed(() => app.draftState?.booster ?? []);
const order = ref<UniqueCardID[]>([]);
// Where the carousel is, in cards: fractional while it moves, so cards follow the finger and coast.
const pos = ref(0);
const dragging = ref(false);
const moving = ref(false); // coasting or easing to a card
let frame = 0;
const lastIndex = computed(() => Math.max(0, packCards.value.length - 1));
const center = computed(() => Math.max(0, Math.min(lastIndex.value, Math.round(pos.value))));

// Keep the player's order for cards still in the pack; a new pack starts in the server's order.
watch(
	booster,
	(cards) => {
		const ids = cards.map((c) => c.uniqueID);
		const kept = order.value.filter((id) => ids.includes(id));
		order.value = kept.concat(ids.filter((id) => !kept.includes(id)));
		cancelAnimationFrame(frame);
		moving.value = false;
		pos.value = kept.length === 0 ? 0 : Math.min(Math.round(pos.value), Math.max(0, order.value.length - 1));
	},
	{ immediate: true }
);

const packCards = computed(() => {
	const byID = new Map(booster.value.map((c) => [c.uniqueID, c]));
	return order.value.map((id) => byID.get(id)).filter((c): c is UniqueCard => c !== undefined);
});
const centerCard = computed(() => packCards.value[center.value]);

function goTo(index: number) {
	animateTo(Math.max(0, Math.min(lastIndex.value, index)));
}

// ---- Zoom: one big card, a few medium ones, or the whole pack as a grid ----------------------------------------
const ZoomStorageKey = "draftmancer-mobile-card-zoom";
const zoom = ref(Math.min(2, Math.max(0, Math.round(Number(localStorage.getItem(ZoomStorageKey)) || 0))));
watch(zoom, (level) => localStorage.setItem(ZoomStorageKey, String(level)));
const gridView = computed(() => zoom.value === 2);

// Sizes the layout needs: the deck area and a card's untransformed size (set in CSS).
const deckEl = ref<HTMLElement | null>(null);
const box = ref({ width: 375, height: 500, cardWidth: 260 });
const CardRatio = 680 / 488;
const CardTop = 26; // px, the card's resting place in CSS

function measure() {
	const deck = deckEl.value;
	if (!deck) return;
	const card = deck.querySelector<HTMLElement>(".card");
	box.value = {
		width: deck.clientWidth,
		height: deck.clientHeight,
		cardWidth: card?.offsetWidth || box.value.cardWidth,
	};
}
const resizeObserver = new ResizeObserver(measure);
onMounted(() => {
	if (deckEl.value) resizeObserver.observe(deckEl.value);
});
onBeforeUnmount(() => resizeObserver.disconnect());
watch(
	() => packCards.value.length > 0,
	() => nextTick(measure)
);

// The grid's column count gives the biggest cards that still fit the whole pack.
const grid = computed(() => {
	const { width, height } = box.value;
	const count = Math.max(1, packCards.value.length);
	const gap = 8;
	let best = { columns: 1, rows: count, cardWidth: 0 };
	for (let columns = 2; columns <= 7; columns++) {
		const rows = Math.ceil(count / columns);
		const cardWidth = Math.min(
			(width - 20 - gap * (columns - 1)) / columns,
			(height - 20 - gap * (rows - 1)) / rows / CardRatio
		);
		if (cardWidth > best.cardWidth) best = { columns, rows, cardWidth };
	}
	return { ...best, gap };
});

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const cardScale = computed(() =>
	gridView.value ? grid.value.cardWidth / box.value.cardWidth : zoom.value === 1 ? 0.68 : 1
);

// Where a card sits, as an offset in px from its resting place in the middle.
function layout(index: number) {
	const offset = index - pos.value; // cards from the middle, fractional while moving
	const k = cardScale.value;
	const cardWidth = box.value.cardWidth;
	if (gridView.value) {
		const { columns, rows, cardWidth: w, gap } = grid.value;
		const h = w * CardRatio;
		const left = (box.value.width - columns * w - (columns - 1) * gap) / 2;
		const top = (box.value.height - rows * h - (rows - 1) * gap) / 2;
		const column = index % columns;
		const row = Math.floor(index / columns);
		return {
			x: left + column * (w + gap) + w / 2 - box.value.width / 2,
			y: top + row * (h + gap) + h / 2 - (CardTop + (cardWidth * CardRatio) / 2),
			scale: k,
			rotate: 0,
			opacity: 1,
			depth: 0,
		};
	}
	// Carousel: neighbours tilt, shrink and fall away to the sides; less so when zoomed out.
	// The middle card is centred in the space it has (never above its resting place).
	const middleY = Math.max(0, box.value.height / 2 - (CardTop + (cardWidth * CardRatio) / 2));
	const t = zoom.value === 1 ? 0.75 : 0;
	const d = Math.abs(offset);
	const near = lerp(0.57, 1.04, t); // first neighbour, in card widths
	const far = lerp(0.13, 1.04, t); // each one after that
	const shrink = lerp(0.2, 0.02, t);
	return {
		x: Math.sign(offset) * (d <= 1 ? d * near : near + (d - 1) * far) * k * cardWidth,
		y: middleY + d * d * lerp(16, 0, t),
		scale: k * Math.max(0.3, d <= 1 ? 1 - shrink * d : 1 - shrink - lerp(0.07, 0.01, t) * (d - 1)),
		rotate: offset * lerp(7, 0, t),
		opacity: Math.max(0, Math.min(1 - d * lerp(0.16, 0.03, t), lerp(4, 9, t) - d)),
		depth: d,
	};
}

// Only transform and opacity change, so moving the carousel never triggers layout.
function cardStyle(index: number) {
	const { x, y, scale, rotate, opacity, depth } = layout(index);
	const selected = isSelected(packCards.value[index]);
	const lift = !gridView.value && selected ? 14 * scale : 0;
	return {
		transform: `translate(${x}px, ${y - lift}px) rotate(${rotate}deg) scale(${selected ? scale * 1.04 : scale})`,
		opacity,
		zIndex: 100 - Math.round(depth * 10),
	};
}

function sendTo(end: "front" | "back") {
	const card = centerCard.value;
	if (!card) return;
	const rest = order.value.filter((id) => id !== card.uniqueID);
	const next = Math.min(lastIndex.value, center.value + 1);
	order.value = end === "front" ? [card.uniqueID, ...rest] : [...rest, card.uniqueID];
	// In the carousel the next card slides into the middle; in the grid the moved card stays current.
	if (gridView.value) pos.value = end === "front" ? 0 : lastIndex.value;
	else if (end === "front") pos.value = next;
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
// The action on the first line; the card's name, which can be long, on its own line below.
const pickLabel = computed((): { action: string; card?: string } => {
	if (!picking.value) return { action: "Waiting" };
	if (missingPicks.value > 0)
		return { action: app.cardsToPick === 1 ? "Tap a card" : `Select ${missingPicks.value} more` };
	if (app.cardsToPick === 1) {
		const card = booster.value.find((c) => c.uniqueID === app.selectedCards[0]);
		return { action: "Pick", card: card?.name };
	}
	return { action: `Pick ${app.cardsToPick} cards` };
});

function pick() {
	if (pickReady.value) app.pickCard();
}

// ---- Touch: the carousel follows the finger and coasts on release; tap the middle card to select it -------------
function stopMoving() {
	cancelAnimationFrame(frame);
	moving.value = false;
}

// Ease out to a card. With a starting speed (cards per ms), the duration is chosen so the ease starts at that speed.
function animateTo(target: number, speed = 0) {
	stopMoving();
	const from = pos.value;
	const distance = target - from;
	if (Math.abs(distance) < 0.001) {
		pos.value = target;
		return;
	}
	const natural = 170 + 90 * Math.sqrt(Math.abs(distance));
	const duration = speed ? Math.min(900, Math.max(170, (3 * Math.abs(distance)) / Math.abs(speed))) : natural;
	const start = performance.now();
	moving.value = true;
	const step = (now: number) => {
		const t = Math.min(1, (now - start) / duration);
		pos.value = from + distance * (1 - (1 - t) ** 3);
		if (t < 1) frame = requestAnimationFrame(step);
		else moving.value = false;
	};
	frame = requestAnimationFrame(step);
}

type Drag = {
	pointerId: number;
	startX: number;
	startY: number;
	startPos: number;
	wasMoving: boolean;
	swiping: boolean;
	pxPerCard: number;
	samples: { t: number; pos: number }[];
};
let drag: Drag | null = null;

function onDeckDown(event: PointerEvent) {
	if (drag) return;
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	drag = {
		pointerId: event.pointerId,
		startX: event.clientX,
		startY: event.clientY,
		startPos: pos.value,
		wasMoving: moving.value,
		swiping: false,
		// Dragging by one neighbour's distance moves one card.
		pxPerCard: Math.abs(layout(Math.round(pos.value) + 1).x - layout(Math.round(pos.value)).x) || 150,
		samples: [],
	};
	stopMoving(); // a touch catches a coasting carousel
}

function onDeckMove(event: PointerEvent) {
	if (!drag || event.pointerId !== drag.pointerId) return;
	const dx = event.clientX - drag.startX;
	if (!drag.swiping && Math.abs(dx) > 6 && !gridView.value) {
		drag.swiping = true;
		dragging.value = true;
	}
	if (!drag.swiping) return;
	let next = drag.startPos - dx / drag.pxPerCard;
	// Past either end the pack resists, then springs back on release.
	if (next < 0) next *= 0.35;
	else if (next > lastIndex.value) next = lastIndex.value + (next - lastIndex.value) * 0.35;
	pos.value = next;
	const now = event.timeStamp;
	drag.samples.push({ t: now, pos: next });
	while (drag.samples.length > 2 && now - drag.samples[0].t > 100) drag.samples.shift();
}

function onDeckUp(event: PointerEvent) {
	if (!drag || event.pointerId !== drag.pointerId) return;
	const done = drag;
	drag = null;
	dragging.value = false;

	if (done.swiping) {
		const first = done.samples[0];
		const last = done.samples[done.samples.length - 1];
		const speed = first && last && last.t > first.t ? (last.pos - first.pos) / (last.t - first.t) : 0;
		// Where a flick would carry the pack, rounded to a card.
		const target = Math.max(0, Math.min(lastIndex.value, Math.round(pos.value + speed * 300)));
		animateTo(target, Math.abs(speed) > 0.0005 ? speed : 0);
		return;
	}
	if (Math.abs(event.clientY - done.startY) > 10) return;
	if (done.wasMoving) {
		animateTo(center.value); // the touch only stopped it
		return;
	}
	tapAt(done.startX, done.startY);
}

function onDeckCancel() {
	drag = null;
	dragging.value = false;
	animateTo(center.value);
}

// Tapping the middle card selects it and tapping another brings it to the middle.
// In the grid, a tap makes that card the current one and selects it.
function tapAt(clientX: number, clientY: number) {
	if (!deckEl.value) return;
	const rect = deckEl.value.getBoundingClientRect();
	const { cardWidth } = box.value;
	const restX = rect.left + rect.width / 2;
	const restY = rect.top + CardTop + (cardWidth * CardRatio) / 2;
	let hit = -1;
	let hitDepth = Infinity;
	packCards.value.forEach((_, index) => {
		const { x, y, scale, opacity, depth } = layout(index);
		if (opacity <= 0.05) return;
		const inside =
			Math.abs(clientX - (restX + x)) <= (scale * cardWidth) / 2 &&
			Math.abs(clientY - (restY + y)) <= (scale * cardWidth * CardRatio) / 2;
		if (inside && depth < hitDepth) {
			hit = index; // the card on top wins
			hitDepth = depth;
		}
	});
	if (hit === -1) return;
	if (gridView.value) {
		const card = packCards.value[hit];
		const wasCurrent = hit === center.value;
		pos.value = hit;
		if (wasCurrent || !isSelected(card)) toggleSelect(card);
	} else if (hit === center.value) {
		if (centerCard.value) toggleSelect(centerCard.value);
	} else goTo(hit);
}

// ---- Pack / Picks: tap switches, holding Picks peeks until you let go ----------------------------------------
const view = ref<"pack" | "picks">("pack");
const peeking = ref(false);
let peekTimer: ReturnType<typeof setTimeout> | null = null;

// Between packs the pack view stays put and says so: with bots the next pack often arrives within
// a fraction of a second, and switching views for that would flash the picks on screen.
const waiting = computed(() => app.gameState !== app.GameState.Picking || packCards.value.length === 0);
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

const statusMessage = computed(() => (reviewing.value ? "Review phase: look over your picks." : ""));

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
	box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
	transition:
		transform 150ms cubic-bezier(0.2, 0.8, 0.2, 1),
		opacity 150ms;
	will-change: transform;
	pointer-events: none;
}

/* While a finger or the coasting animation moves the cards, they follow it exactly. */
.deck.live .card {
	transition: none;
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

/* Outlines are drawn before the card is scaled down, so they are thickened to keep their size when zoomed out. */
.deck.grid .card.current:not(.selected):not(.burning) {
	box-shadow: 0 0 0 calc(2px / var(--k, 1)) var(--text);
}

/* The desktop's selection mark: a green glow, made a little stronger to read at arm's length. */
.card.selected {
	box-shadow:
		0 0 calc(4px / var(--k, 1)) calc(3px / var(--k, 1)) var(--green),
		0 0 calc(22px / var(--k, 1)) calc(6px / var(--k, 1)) rgba(3, 139, 6, 0.7);
}

.card.burning {
	box-shadow: 0 0 calc(4px / var(--k, 1)) calc(3px / var(--k, 1)) var(--red);
}

.card.burning img {
	filter: grayscale(0.7) brightness(0.7);
}

.burn-tag {
	position: absolute;
	top: 40%;
	left: 50%;
	transform: translateX(-50%) rotate(-12deg);
	padding: 4px 12px;
	border: 2px solid #fff;
	border-radius: 4px;
	background: darkred;
	color: #fff;
	font-size: 1.1rem;
	font-weight: 700;
	letter-spacing: 0.1rem;
	text-transform: uppercase;
}

/* A pack you already picked from may linger until the next one arrives; it is not yours to pick from. */
.deck.waiting .card {
	visibility: hidden;
}

.pack-waiting {
	position: absolute;
	inset: 0;
	margin: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	color: var(--muted);
	font-variant: small-caps;
	font-size: 1.2rem;
}

.zoom-row {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 0 18px;
}

.zoom-row input {
	flex: 1;
	height: 36px;
	accent-color: var(--blue);
}

.zoom-icon {
	flex: none;
	border-radius: 1px;
	background: var(--muted);
}

.zoom-icon.one {
	width: 12px;
	height: 17px;
}

.zoom-icon.grid-icon {
	width: 6px;
	height: 8px;
	margin: 0 8px 10px 0;
	box-shadow:
		8px 0 var(--muted),
		0 10px var(--muted),
		8px 10px var(--muted);
}

.order-row {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 4px 12px 10px;
}

.order-row .btn {
	flex: 1;
}

.order-row .btn.stop {
	flex: 0.7;
}

.position {
	flex: none;
	width: 56px;
	text-align: center;
	font-size: 0.9rem;
	color: var(--muted);
	font-variant-numeric: tabular-nums;
}

.picks-view {
	overflow-y: auto;
	background: var(--bg);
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
