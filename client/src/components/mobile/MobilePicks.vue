<template>
	<div class="picks">
		<div class="picks-head">
			<h2 class="section-title">
				Your picks <span class="count">{{ cards.length }}</span>
			</h2>
			<span class="hint">{{ hint }}</span>
		</div>

		<div class="summary">
			<div class="color-counts">
				<span
					v-for="group in colorCounts"
					:key="group.key"
					class="color-count"
					:class="{ none: group.count === 0 }"
					:aria-label="`${group.label}: ${group.count}`"
				>
					<img v-if="group.symbol" :src="group.symbol" alt="" class="mana-symbol" />
					<i v-else class="gold" aria-hidden="true"></i>
					{{ group.count }}
				</span>
			</div>
			<div class="curve" aria-label="Mana curve">
				<div v-for="bar in curve" :key="bar.label" class="curve-bar">
					<span class="curve-count">{{ bar.count || "" }}</span>
					<b :style="{ height: `${bar.height}px` }"></b>
					{{ bar.label }}
				</div>
			</div>
		</div>

		<div class="views" role="group" aria-label="Display">
			<button
				v-for="option in DisplayOptions"
				:key="option.value"
				type="button"
				class="btn"
				:class="{ on: display === option.value }"
				:aria-pressed="display === option.value"
				@click="display = option.value"
			>
				{{ option.label }}
			</button>
		</div>

		<p v-if="cards.length === 0" class="empty">No picks yet. They land here, sorted by colour and cost.</p>

		<!-- List: one coloured bar per card -->
		<div v-else-if="display === 'list'" class="pick-list">
			<button
				v-for="card in sorted"
				:key="card.uniqueID"
				type="button"
				class="pick-row"
				:style="{ background: groupStyle(card).color, color: groupStyle(card).ink }"
				@click="zoomed = card"
			>
				<span class="name">{{ card.name }}</span>
				<span class="cost">
					<img v-for="(symbol, i) in manaSymbols(card)" :key="i" :src="symbol" alt="" class="mana-symbol" />
				</span>
			</button>
		</div>

		<!-- Grid: card images, three across -->
		<div v-else-if="display === 'grid'" class="pick-grid">
			<button v-for="card in sorted" :key="card.uniqueID" type="button" class="grid-card" @click="zoomed = card">
				<img :src="cardImage(card, app.language)" :alt="card.name" loading="lazy" decoding="async" />
			</button>
		</div>

		<!-- Stacks: a column per mana value, cards overlapping so each name shows -->
		<div v-else class="stacks">
			<div v-for="column in stacks" :key="column.label" class="stack">
				<div class="stack-head">
					{{ column.label }} <span class="count">· {{ column.cards.length }}</span>
				</div>
				<button
					v-for="card in column.cards"
					:key="card.uniqueID"
					type="button"
					class="stack-card"
					@click="zoomed = card"
				>
					<img :src="cardImage(card, app.language)" :alt="card.name" loading="lazy" decoding="async" />
				</button>
			</div>
		</div>

		<div v-if="zoomed" class="zoom" role="dialog" :aria-label="zoomed.name" @click="zoomed = null">
			<img :src="cardImage(zoomed, app.language)" :alt="zoomed.name" />
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { UniqueCard } from "@/CardTypes";
import { parseManaSymbols } from "../../ManaSymbols";
import { cardImage, colorGroup, ColorGroups, sortByColorThenCost, useApp } from "./appContext";

const props = withDefaults(defineProps<{ cards: UniqueCard[]; hint?: string }>(), { hint: "" });
const app = useApp();
const zoomed = ref<UniqueCard | null>(null);

type Display = "list" | "grid" | "stacks";
const DisplayOptions: { value: Display; label: string }[] = [
	{ value: "list", label: "List" },
	{ value: "grid", label: "Grid" },
	{ value: "stacks", label: "Stacks" },
];
const DisplayStorageKey = "draftmancer-mobile-picks-display";
const stored = localStorage.getItem(DisplayStorageKey);
const display = ref<Display>(DisplayOptions.some((o) => o.value === stored) ? (stored as Display) : "list");
watch(display, (value) => localStorage.setItem(DisplayStorageKey, value));

const symbolURL = (symbol: string) => parseManaSymbols(symbol)[0]?.svg_uri;
const manaSymbols = (card: UniqueCard) => parseManaSymbols(card.mana_cost ?? "").map((s) => s.svg_uri);

const Groups: Record<string, { label: string; color: string; ink: string; symbol?: string }> = {
	W: { label: "White", color: "#e8dfc4", ink: "#2a2418", symbol: "{W}" },
	U: { label: "Blue", color: "#3e78b5", ink: "#ffffff", symbol: "{U}" },
	B: { label: "Black", color: "#4a4148", ink: "#ffffff", symbol: "{B}" },
	R: { label: "Red", color: "#c4553b", ink: "#ffffff", symbol: "{R}" },
	G: { label: "Green", color: "#3f7d4a", ink: "#ffffff", symbol: "{G}" },
	M: { label: "Multicolour", color: "#c9a646", ink: "#1f1a0c" },
	C: { label: "Colourless", color: "#9aa0a6", ink: "#16181a", symbol: "{C}" },
};
const groupStyle = (card: UniqueCard) => Groups[colorGroup(card)];

const sorted = computed(() => sortByColorThenCost(props.cards));

const colorCounts = computed(() =>
	ColorGroups.map((key) => {
		const group = Groups[key];
		return {
			key,
			label: group.label,
			symbol: group.symbol ? symbolURL(group.symbol) : undefined,
			count: props.cards.filter((c) => colorGroup(c) === key).length,
		};
	})
);

const isLand = (card: UniqueCard) => card.type.includes("Land");

// Lands are left out of the curve: it is about what you'll cast.
const curve = computed(() => {
	const spells = props.cards.filter((c) => !isLand(c));
	const counts = [0, 1, 2, 3, 4, 5, 6].map(
		(cost) => spells.filter((c) => (cost === 6 ? c.cmc >= 6 : Math.floor(c.cmc) === cost)).length
	);
	const peak = Math.max(1, ...counts);
	return counts.map((count, cost) => ({
		label: cost === 6 ? "6+" : String(cost),
		count,
		height: Math.round((count / peak) * 30) + 2,
	}));
});

// One column per mana value that has cards, lands last.
const stacks = computed(() => {
	const columns: { label: string; cards: UniqueCard[] }[] = [];
	for (let cost = 0; cost <= 6; cost++) {
		const cards = sorted.value.filter((c) => !isLand(c) && (cost === 6 ? c.cmc >= 6 : Math.floor(c.cmc) === cost));
		if (cards.length) columns.push({ label: `${cost === 6 ? "6+" : cost} mana`, cards });
	}
	const lands = sorted.value.filter(isLand);
	if (lands.length) columns.push({ label: "Lands", cards: lands });
	return columns;
});
</script>

<style scoped>
.picks {
	padding: 12px 14px 24px;
}

.picks-head {
	display: flex;
	justify-content: space-between;
	align-items: baseline;
	gap: 12px;
}

.count {
	margin-left: 4px;
	font-size: 0.9rem;
	font-weight: 400;
	font-variant: normal;
	color: var(--muted);
}

.hint {
	font-size: 0.8rem;
	color: var(--muted);
}

.summary {
	margin-top: 8px;
	padding-bottom: 10px;
	border-bottom: 1px solid var(--rule);
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.color-counts {
	display: flex;
	justify-content: space-between;
}

.color-count {
	display: flex;
	align-items: center;
	gap: 4px;
	font-weight: 700;
	font-variant-numeric: tabular-nums;
	color: var(--strong);
}

.color-count.none {
	opacity: 0.35;
}

.mana-symbol {
	width: 16px;
	height: 16px;
}

.gold {
	width: 16px;
	height: 16px;
	border-radius: 50%;
	background: #c9a646;
}

.curve {
	height: 62px;
	display: flex;
	align-items: flex-end;
	gap: 6px;
}

.curve-bar {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 2px;
	font-size: 0.75rem;
	color: var(--muted);
}

.curve-count {
	font-size: 0.7rem;
	min-height: 0.9em;
	color: var(--text);
}

.curve-bar b {
	width: 100%;
	background: var(--link);
}

.views {
	margin: 12px 0;
	display: flex;
}

.views .btn {
	flex: 1;
	border-radius: 0;
}

.views .btn + .btn {
	border-left: 0;
}

.views .btn:first-child {
	border-radius: 4px 0 0 4px;
}

.views .btn:last-child {
	border-radius: 0 4px 4px 0;
}

.views .btn.on {
	background: #383838;
}

.empty {
	padding: 24px 0;
	text-align: center;
	color: var(--muted);
}

/* List */
.pick-list {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.pick-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 10px;
	min-height: 40px;
	padding: 0 10px;
	border-radius: 4px;
	font-weight: 700;
	text-align: left;
}

.name {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.cost {
	flex: none;
	display: flex;
	gap: 1px;
}

/* Grid */
.pick-grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 6px;
}

.grid-card img,
.stack-card img {
	display: block;
	width: 100%;
	aspect-ratio: 488 / 680;
	border-radius: 4.75% / 3.5%;
	background: #151515;
}

/* Stacks: each card shows its title bar; the last one shows whole */
.stacks {
	display: flex;
	gap: 8px;
	overflow-x: auto;
	margin: 0 -14px;
	padding: 0 14px 8px;
}

.stack {
	flex: none;
	width: 112px;
	display: flex;
	flex-direction: column;
}

.stack-head {
	padding-bottom: 4px;
	font-weight: 700;
	font-variant: small-caps;
	color: var(--text);
}

.stack-card {
	display: block;
	width: 100%;
}

.stack-card + .stack-card {
	margin-top: -116%; /* leaves the top of the card above, with its name, visible */
}

.zoom {
	position: fixed;
	inset: 0;
	z-index: 20;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20px;
	background: rgba(0, 0, 0, 0.85);
}

.zoom img {
	width: min(92vw, 420px);
	border-radius: 4.75% / 3.5%;
}
</style>
