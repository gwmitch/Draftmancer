// When to use the phone layout. Kept small: App.ts loads this eagerly, the layout itself is loaded on demand.
import { Alert, ButtonColor } from "../../alerts";

// "ask": ask on the first draft started on a phone, then remember the answer as "mobile" or "desktop".
export type Layout = "ask" | "mobile" | "desktop";

export function isLayout(value: unknown): value is Layout {
	return value === "ask" || value === "mobile" || value === "desktop";
}

// A phone: a small screen whose main pointer is a finger. A narrow desktop window does not count.
export const PhoneScreenQuery = window.matchMedia("(max-width: 700px) and (pointer: coarse)");

// Resolves to true (phone layout), false (desktop layout), or null if the question was dismissed.
export async function askToUsePhoneLayout(): Promise<boolean | null> {
	const result = await Alert.fire({
		title: "Use the phone layout?",
		text: "It is made for drafting on a phone: one card at a time, a big Pick button and the timer always in view. You can switch back at any time.",
		showDenyButton: true,
		confirmButtonText: "Phone layout",
		denyButtonText: "Desktop layout",
		confirmButtonColor: ButtonColor.Safe,
		denyButtonColor: "#555", // neither choice is a warning
	});
	if (result.isConfirmed) return true;
	if (result.isDenied) return false;
	return null;
}
