// The phone layout is a second view of the same app: App.ts keeps owning the socket, the session and the draft
// state, and provides itself to these components. They read that state and call App's own methods
// (pickCard, startDraft, ...) so both layouts behave the same and stay in sync with the server.
import { inject } from "vue";
import type AppDefinition from "../../App";
import type { Card, UniqueCard } from "@/CardTypes";
import type { Language } from "@/Types";
import { displayedFrontImageURIs } from "../../altArtDisplay";

export type DraftmancerApp = InstanceType<typeof AppDefinition>;

export const AppInjectionKey = "draftmancerApp";

export function useApp(): DraftmancerApp {
	const app = inject<DraftmancerApp>(AppInjectionKey);
	if (!app) throw new Error("Mobile components must be rendered inside App.");
	return app;
}

export function cardImage(card: Card, language: Language): string {
	const uris = displayedFrontImageURIs(card);
	return uris[language] ?? uris["en"];
}

// "{2}{U}{U}" -> "2UU": compact enough for a list row.
export function shortManaCost(card: Card): string {
	return (card.mana_cost ?? "").replace(/[{}]/g, "").replace(/\/\//g, " // ");
}

const ColorOrder = ["W", "U", "B", "R", "G"];

// One group per colour, then gold (multicolour) and colourless.
export function colorGroup(card: Card): string {
	if (card.colors.length > 1) return "M";
	if (card.colors.length === 1) return card.colors[0];
	return "C";
}

export const ColorGroups = [...ColorOrder, "M", "C"];

export function sortByColorThenCost(cards: UniqueCard[]): UniqueCard[] {
	return cards
		.slice()
		.sort(
			(a, b) =>
				ColorGroups.indexOf(colorGroup(a)) - ColorGroups.indexOf(colorGroup(b)) ||
				a.cmc - b.cmc ||
				a.name.localeCompare(b.name)
		);
}
