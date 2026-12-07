// The phone layout is a second view of the same app: App.ts keeps owning the socket, the session and the draft
// state, and provides itself to these components. They read that state and call App's own methods
// (pickCard, burnCard, ...) so both layouts behave the same and stay in sync with the server.
import { inject } from "vue";
import type AppDefinition from "../../App";
import type { Card, UniqueCard } from "@/CardTypes";
import type { Language } from "@/Types";
import { displayedFrontImageURIs } from "../../altArtDisplay";

type DraftmancerApp = InstanceType<typeof AppDefinition>;

// Everything the phone layout uses from App, and nothing else: this list is its whole contract with App.
// State it only reads is read-only here; the two fields it changes are listed separately.
export type PhoneLayoutApp = Readonly<
	Pick<
		DraftmancerApp,
		// Game and draft state
		| "GameState"
		| "gameState"
		| "draftState"
		| "passingOrder"
		| "pickTimer"
		| "maxTimer"
		| "cardsToPick"
		| "cardsToBurnThisRound"
		| "burningCards"
		| "pickInFlight"
		// Picks and the deck
		| "deck"
		| "sideboard"
		| "lands"
		| "preferredBasics"
		| "sideboardBasics"
		| "language"
		// Connection
		| "socket"
		| "socketConnected"
		// Actions, the same ones the desktop layout uses
		| "selectCard"
		| "restoreCard"
		| "burnCard"
		| "pickCard"
		| "setLayout"
	>
> &
	Pick<DraftmancerApp, "selectedCards" | "phoneLayoutPaused">;

export const AppInjectionKey = "draftmancerApp";

export function useApp(): PhoneLayoutApp {
	const app = inject<PhoneLayoutApp>(AppInjectionKey);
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

// One group per color, then gold (multicolor) and colorless.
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
