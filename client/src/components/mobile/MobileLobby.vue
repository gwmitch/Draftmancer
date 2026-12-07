<template>
	<header class="lobby-head">
		<div>
			<div class="label">Session</div>
			<div class="session-id">{{ app.sessionID }}</div>
		</div>
		<button type="button" class="soft" @click="share">Share link</button>
	</header>

	<main class="lobby-body">
		<section class="block">
			<label class="label" for="mobile-user-name">Your name</label>
			<input
				id="mobile-user-name"
				class="field"
				:value="app.userName"
				maxlength="50"
				autocomplete="nickname"
				@change="setUserName"
			/>
		</section>

		<section class="block">
			<div class="label row">
				<span>Players · {{ app.sessionUsers.length }}{{ app.bots > 0 ? ` + ${app.bots} bots` : "" }}</span>
			</div>
			<div v-for="user in app.sessionUsers" :key="user.userID" class="list-row">
				<span class="strong">{{ user.userName }}</span>
				<span class="muted">{{ user.userID === app.sessionOwner ? "host" : "" }}</span>
			</div>
		</section>

		<section class="block">
			<div class="label row">
				<span>Draft</span>
				<span>{{ isHost ? "you host" : "set by the host" }}</span>
			</div>
			<label class="list-row">
				<span class="muted">Cards</span>
				<span v-if="app.useCustomCardList" class="strong">{{ app.customCardList?.name ?? "Custom list" }}</span>
				<select v-else class="inline-select" :disabled="!isHost" :value="currentSet" @change="setSet">
					<option value="">All cards</option>
					<option v-for="set in sets" :key="set.code" :value="set.code">{{ set.fullName }}</option>
				</select>
			</label>
			<div class="list-row">
				<span class="muted">Bots</span>
				<span class="stepper">
					<button
						type="button"
						:disabled="!isHost || app.bots <= 0"
						aria-label="One bot fewer"
						@click="app.bots--"
					>
						−
					</button>
					<span class="strong">{{ app.bots }}</span>
					<button
						type="button"
						:disabled="!isHost || app.bots >= 7"
						aria-label="One bot more"
						@click="app.bots++"
					>
						+
					</button>
				</span>
			</div>
			<label class="list-row">
				<span class="muted">Pick timer</span>
				<select
					class="inline-select"
					:disabled="!isHost"
					:value="app.maxTimer"
					@change="app.maxTimer = Number(($event.target as HTMLSelectElement).value)"
				>
					<option v-for="t in timerChoices" :key="t" :value="t">{{ t === 0 ? "Off" : `${t} s` }}</option>
				</select>
			</label>
			<p class="note">Other settings and game modes are in the desktop layout.</p>
		</section>

		<section class="block">
			<label class="label" for="mobile-join">Join another session</label>
			<form class="join" @submit.prevent="join">
				<input
					id="mobile-join"
					v-model.trim="joinCode"
					class="field"
					autocapitalize="off"
					autocomplete="off"
					placeholder="Session code"
				/>
				<button type="submit" class="soft" :disabled="!joinCode">Join</button>
			</form>
		</section>

		<button type="button" class="text-button" @click="app.setLayout('desktop')">Use the desktop layout</button>
	</main>

	<footer class="lobby-foot">
		<button v-if="isHost" type="button" class="start" @click="app.startDraft()">Start draft</button>
		<p v-else class="muted center">Waiting for the host to start the draft</p>
	</footer>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useApp } from "./appContext";
import { fireToast } from "../../alerts";
import type { SetCode } from "@/Types";

const app = useApp();
const joinCode = ref("");
const timerChoices = [0, 30, 45, 60, 75, 90, 120];

const isHost = computed(() => app.userID === app.sessionOwner);

// Main sets, newest first.
const sets = computed(() =>
	[...new Set(app.primarySets)]
		.filter((code) => code in app.setsInfos)
		.sort((a, b) => app.sets.indexOf(b) - app.sets.indexOf(a))
		.map((code) => app.setsInfos[code])
);
const currentSet = computed(() => app.setRestriction[0] ?? "");

function setSet(event: Event) {
	const code = (event.target as HTMLSelectElement).value as SetCode;
	app.setRestriction = code ? [code] : [];
}

function setUserName(event: Event) {
	const name = (event.target as HTMLInputElement).value.trim();
	if (name) app.userName = name;
}

function join() {
	if (joinCode.value) app.sessionID = joinCode.value;
	joinCode.value = "";
}

async function share() {
	const url = `${window.location.origin}/?session=${encodeURIComponent(app.sessionID ?? "")}`;
	if (navigator.share) {
		try {
			await navigator.share({ title: "Draftmancer", url });
			return;
		} catch {
			// Cancelled or unavailable: fall back to copying.
		}
	}
	// Sharing and the clipboard API both need HTTPS; on a plain-HTTP home server, offer the link to copy by hand.
	try {
		await navigator.clipboard.writeText(url);
		fireToast("success", "Session link copied to clipboard!");
	} catch {
		window.prompt("Copy this link and send it to your friends:", url);
	}
}
</script>

<style scoped>
.lobby-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	padding: calc(14px + env(safe-area-inset-top)) 16px 14px;
	background: var(--panel);
}

.session-id {
	font-size: 1.35rem;
	font-weight: 800;
	color: var(--strong);
	letter-spacing: 1px;
	word-break: break-all;
}

.lobby-body {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	padding: 16px;
	display: flex;
	flex-direction: column;
	gap: 20px;
}

.block {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.label {
	font-size: 0.75rem;
	font-weight: 700;
	letter-spacing: 0.5px;
	text-transform: uppercase;
	color: var(--muted);
}

.row {
	display: flex;
	justify-content: space-between;
}

.field {
	height: 50px;
	padding: 0 14px;
	border-radius: 10px;
	border: 1px solid var(--line);
	background: var(--raised);
	color: var(--strong);
	font: inherit;
	font-size: 16px; /* 16px stops iOS from zooming in on focus */
}

.list-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	min-height: 48px;
	padding: 4px 6px 4px 14px;
	border-radius: 10px;
	background: var(--raised);
}

.strong {
	font-weight: 700;
	color: var(--strong);
}

.muted {
	color: var(--muted);
}

.center {
	text-align: center;
}

.inline-select {
	max-width: 62%;
	height: 40px;
	padding: 0 8px;
	border-radius: 8px;
	border: 0;
	background: var(--line);
	color: var(--strong);
	font: inherit;
	font-weight: 700;
	font-size: 16px;
	text-align: right;
}

.stepper {
	display: flex;
	align-items: center;
	gap: 6px;
}

.stepper button {
	width: 44px;
	height: 40px;
	border-radius: 8px;
	background: var(--line);
	font-size: 1.3rem;
	font-weight: 700;
}

.stepper .strong {
	width: 24px;
	text-align: center;
}

button:disabled {
	opacity: 0.4;
}

.note {
	margin: 0;
	font-size: 0.8rem;
	color: #8f8f8f;
}

.join {
	display: flex;
	gap: 10px;
}

.join .field {
	flex: 1;
	min-width: 0;
}

.soft {
	min-width: 96px;
	height: 48px;
	padding: 0 16px;
	border-radius: 10px;
	background: var(--line);
	font-weight: 700;
}

.text-button {
	align-self: center;
	padding: 12px;
	background: none;
	color: var(--muted);
	text-decoration: underline;
}

.lobby-foot {
	padding: 10px 12px calc(14px + env(safe-area-inset-bottom));
	background: var(--panel);
	display: flex;
	flex-direction: column;
}

.start {
	width: 100%;
	height: 58px;
	border-radius: 12px;
	background: var(--green);
	color: #fff;
	font-size: 1.1rem;
	font-weight: 800;
}
</style>
