<template>
	<div class="picks">
		<div class="picks-head">
			<h2>Your picks · {{ cards.length }}</h2>
			<span class="hint">{{ hint }}</span>
		</div>

		<div class="color-counts">
			<div
				v-for="group in colorCounts"
				:key="group.key"
				class="color-count"
				:aria-label="`${group.label}: ${group.count}`"
			>
				<i :style="{ background: group.color }"></i>
				{{ group.count }}
			</div>
		</div>

		<div class="curve" aria-label="Mana curve">
			<div v-for="bar in curve" :key="bar.label" class="curve-bar">
				<b :style="{ height: `${bar.height}px`, opacity: bar.count ? 1 : 0.25 }"></b>
				{{ bar.label }}
			</div>
		</div>

		<div class="pick-list">
			<button
				v-for="card in sorted"
				:key="card.uniqueID"
				type="button"
				class="pick-row"
				:style="{ background: groupStyle(card).color, color: groupStyle(card).ink }"
				@click="zoomed = card"
			>
				<span class="name">{{ card.name }}</span>
				<span class="cost">{{ shortManaCost(card) }}</span>
			</button>
			<p v-if="cards.length === 0" class="empty">No picks yet. They land here, sorted by colour and cost.</p>
		</div>

		<div v-if="zoomed" class="zoom" role="dialog" :aria-label="zoomed.name" @click="zoomed = null">
			<img :src="cardImage(zoomed, app.language)" :alt="zoomed.name" />
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { UniqueCard } from "@/CardTypes";
import { cardImage, colorGroup, ColorGroups, shortManaCost, sortByColorThenCost, useApp } from "./appContext";

const props = withDefaults(defineProps<{ cards: UniqueCard[]; hint?: string }>(), { hint: "" });
const app = useApp();
const zoomed = ref<UniqueCard | null>(null);

const Groups: Record<string, { label: string; color: string; ink: string }> = {
	W: { label: "White", color: "#e8dfc4", ink: "#2a2418" },
	U: { label: "Blue", color: "#3e78b5", ink: "#ffffff" },
	B: { label: "Black", color: "#4a4148", ink: "#ffffff" },
	R: { label: "Red", color: "#c4553b", ink: "#ffffff" },
	G: { label: "Green", color: "#3f7d4a", ink: "#ffffff" },
	M: { label: "Multicolour", color: "#c9a646", ink: "#1f1a0c" },
	C: { label: "Colourless", color: "#9aa0a6", ink: "#16181a" },
};
const groupStyle = (card: UniqueCard) => Groups[colorGroup(card)];

const sorted = computed(() => sortByColorThenCost(props.cards));

const colorCounts = computed(() =>
	ColorGroups.map((key) => ({
		key,
		...Groups[key],
		count: props.cards.filter((c) => colorGroup(c) === key).length,
	}))
);

// Lands are left out of the curve: it is about what you'll cast.
const curve = computed(() => {
	const spells = props.cards.filter((c) => !c.type.includes("Land"));
	const counts = [0, 1, 2, 3, 4, 5, 6].map(
		(cost) => spells.filter((c) => (cost === 6 ? c.cmc >= 6 : Math.floor(c.cmc) === cost)).length
	);
	const peak = Math.max(1, ...counts);
	return counts.map((count, cost) => ({
		label: cost === 6 ? "6+" : String(cost),
		count,
		height: Math.round((count / peak) * 34) + 2,
	}));
});
</script>

<style scoped>
.picks {
	padding: 14px 16px 24px;
}

.picks-head {
	display: flex;
	justify-content: space-between;
	align-items: baseline;
}

.picks-head h2 {
	margin: 0;
	font-size: 1.05rem;
	color: var(--strong);
}

.hint {
	font-size: 0.75rem;
	color: var(--muted);
}

.color-counts {
	margin-top: 12px;
	display: grid;
	grid-template-columns: repeat(7, minmax(0, 1fr));
	gap: 6px;
}

.color-count {
	padding: 6px 0;
	border-radius: 8px;
	background: var(--raised);
	text-align: center;
	font-weight: 800;
	color: #eee;
}

.color-count i {
	display: block;
	width: 14px;
	height: 14px;
	margin: 0 auto 4px;
	border-radius: 7px;
}

.curve {
	margin-top: 12px;
	height: 64px;
	padding: 8px 10px;
	border-radius: 8px;
	background: var(--raised);
	display: flex;
	align-items: flex-end;
	gap: 6px;
}

.curve-bar {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 3px;
	font-size: 0.65rem;
	color: var(--muted);
}

.curve-bar b {
	width: 100%;
	border-radius: 3px;
	background: #5b8fd6;
}

.pick-list {
	margin-top: 14px;
	display: flex;
	flex-direction: column;
	gap: 5px;
}

.pick-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 10px;
	min-height: 44px;
	padding: 0 12px;
	border-radius: 8px;
	font-weight: 700;
	text-align: left;
}

.cost {
	letter-spacing: 1px;
	white-space: nowrap;
}

.empty {
	padding: 24px 0;
	text-align: center;
	color: #8f8f8f;
}

.zoom {
	position: fixed;
	inset: 0;
	z-index: 20;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20px;
	background: rgba(0, 0, 0, 0.8);
}

.zoom img {
	width: min(92vw, 420px);
	border-radius: 4.75% / 3.5%;
}
</style>
