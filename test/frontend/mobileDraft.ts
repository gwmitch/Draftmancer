import { after, before, describe, it } from "mocha";
import { expect } from "chai";
import { ElementHandle, Page } from "puppeteer";
import { browsersCleanup, pages, setBrowsersAndPages, startBrowsers } from "./src/common.js";

// The phone layout (client/src/components/mobile): a full draft against bots at phone size.

// Tap the card in the middle of the pack, then the Pick button. Resolves once the pick went through.
async function pickTheMiddleCard(page: Page) {
	const where = await page.$eval(".where", (e) => e.textContent);
	const deck = await page.waitForSelector(".deck:not(.waiting) .card");
	expect(deck).to.exist;
	// A pop-up (like "Draft Started!") would take the tap.
	await page.waitForSelector(".swal2-container", { hidden: true });
	const box = await (await page.$(".deck"))!.boundingBox();
	await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
	await page.waitForSelector(".pick-button:not(.idle)", { timeout: 2000 });
	await page.click(".pick-button");
	// The next pick, or the deck screen once the draft is over.
	await page.waitForFunction(
		(previous) => document.querySelector(".where")?.textContent !== previous,
		{ timeout: 10000 },
		where
	);
}

describe("Front End - Phone layout", function () {
	this.timeout(100000);
	// One player, so no session link to share: start the browser directly.
	before(async function () {
		setBrowsersAndPages(...(await startBrowsers(1)));
	});
	after(async function () {
		await browsersCleanup();
	});

	it("Switches to the phone layout when the draft starts", async function () {
		const page = pages[0];
		await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
		await page.goto(`http://localhost:${process.env.PORT}/?layout=mobile`, { waitUntil: "networkidle0" });

		// The lobby stays on the desktop layout.
		expect(await page.$(".mobile-app")).to.be.null;
		const [start] = (await page.$$("xpath/.//button[contains(., 'Start')]")) as ElementHandle<Element>[];
		expect(start).to.exist;
		await start.click();
		const [alone] = (await page.$$(
			"xpath/.//button[contains(., 'Draft alone with 7 bots')]"
		)) as ElementHandle<Element>[];
		expect(alone).to.exist;
		await alone.click();

		await page.waitForSelector(".mobile-app .deck .card", { visible: true });
	});

	let picks = 0;

	it("Picks every card by tapping the middle card and Pick", async function () {
		const page = pages[0];
		while ((await page.$(".deck-head")) === null) {
			await pickTheMiddleCard(page);
			++picks;
			expect(picks).to.be.below(100);
		}
		expect(picks).to.be.above(0);
	});

	it("Shows every pick on the deck screen", async function () {
		const page = pages[0];
		await page.waitForSelector(".deck-head");
		const listButton = (await page.$$("xpath/.//button[contains(., 'List')]")) as ElementHandle<Element>[];
		await listButton[0].click();
		const rows = await page.$$(".pick-row");
		expect(rows.length).to.equal(picks);
	});

	it("Goes back to the lobby on the desktop layout", async function () {
		const page = pages[0];
		const [lobby] = (await page.$$("xpath/.//button[contains(., 'Lobby')]")) as ElementHandle<Element>[];
		await lobby.click();
		await page.waitForSelector("#main-container");
		expect(await page.$(".mobile-app")).to.be.null;
	});
});
