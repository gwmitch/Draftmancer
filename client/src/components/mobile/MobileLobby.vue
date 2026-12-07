<template>
	<header class="lobby-head">
		<div class="session">
			<span class="session-label">Session</span>
			<span class="session-id">{{ app.sessionID }}</span>
		</div>
		<button type="button" class="btn" @click="share">Share link</button>
	</header>

	<main class="lobby-body">
		<section>
			<label class="section-title" for="mobile-user-name">Your name</label>
			<input
				id="mobile-user-name"
				class="field"
				:value="app.userName"
				maxlength="50"
				autocomplete="nickname"
				@change="setUserName"
			/>
		</section>

		<section>
			<h2 class="section-title">
				Players
				<span class="count">{{ app.sessionUsers.length }}{{ app.bots > 0 ? ` + ${app.bots} bots` : "" }}</span>
			</h2>
			<div v-for="user in app.sessionUsers" :key="user.userID" class="row">
				<span class="player">{{ user.userName }}</span>
				<span v-if="user.userID === app.sessionOwner" class="muted">Host</span>
			</div>
		</section>

		<section>
			<h2 class="section-title">
				Draft
				<span class="count">{{ isHost ? "You host" : "Set by the host" }}</span>
			</h2>
			<label class="row">
				<span>Cards</span>
				<span v-if="app.useCustomCardList" class="value">{{ app.customCardList?.name ?? "Custom list" }}</span>
				<select v-else class="field setting" :disabled="!isHost" :value="currentSet" @change="setSet">
					<option value="">All cards</option>
					<option v-for="set in sets" :key="set.code" :value="set.code">{{ set.fullName }}</option>
				</select>
			</label>
			<div class="row">
				<span>Bots</span>
				<span class="stepper">
					<button
						type="button"
						class="btn"
						:disabled="!isHost || app.bots <= 0"
						aria-label="One bot fewer"
						@click="app.bots--"
					>
						−
					</button>
					<span class="value">{{ app.bots }}</span>
					<button
						type="button"
						class="btn"
						:disabled="!isHost || app.bots >= 7"
						aria-label="One bot more"
						@click="app.bots++"
					>
						+
					</button>
				</span>
			</div>
			<label class="row">
				<span>Pick timer</span>
				<select
					class="field setting"
					:disabled="!isHost"
					:value="app.maxTimer"
					@change="app.maxTimer = Number(($event.target as HTMLSelectElement).value)"
				>
					<option v-for="t in timerChoices" :key="t" :value="t">{{ t === 0 ? "Off" : `${t} s` }}</option>
				</select>
			</label>
			<p class="note">Other settings and game modes are in the desktop layout.</p>
		</section>

		<section>
			<label class="section-title" for="mobile-join">Join another session</label>
			<form class="join" @submit.prevent="join">
				<input
					id="mobile-join"
					v-model.trim="joinCode"
					class="field"
					autocapitalize="off"
					autocomplete="off"
					placeholder="Session code"
				/>
				<button type="submit" class="btn" :disabled="!joinCode">Join</button>
			</form>
		</section>

		<button type="button" class="link" @click="app.setLayout('desktop')">Use the desktop layout</button>
	</main>

	<footer class="lobby-foot">
		<button v-if="isHost" type="button" class="btn big confirm" @click="app.startDraft()">Start draft</button>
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
	padding: calc(10px + env(safe-area-inset-top)) 16px 10px;
	background: var(--panel);
	border-bottom: 1px solid var(--rule);
}

.session {
	min-width: 0;
	display: flex;
	flex-direction: column;
}

.session-label {
	font-variant: small-caps;
	color: var(--muted);
}

.session-id {
	font-size: 1.3rem;
	font-weight: 700;
	color: var(--strong);
	overflow-wrap: anywhere;
}

.lobby-body {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	padding: 14px 16px 20px;
	display: flex;
	flex-direction: column;
	gap: 22px;
}

section {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.section-title {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 12px;
}

.count {
	font-size: 0.9rem;
	font-weight: 400;
	font-variant: normal;
	color: var(--muted);
}

/* Rows are separated by rules, not boxed. */
.row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	min-height: 52px;
	border-bottom: 1px solid var(--rule);
}

.player,
.value {
	min-width: 0;
	font-weight: 700;
	color: var(--strong);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.muted {
	color: var(--muted);
}

.center {
	text-align: center;
}

.setting {
	flex: 0 1 auto;
	min-width: 0;
	max-width: 70%;
	text-overflow: ellipsis;
}

.setting:disabled {
	opacity: 0.6;
}

.stepper {
	display: flex;
	align-items: center;
	gap: 8px;
}

.stepper .btn {
	width: 48px;
	padding: 0;
	font-size: 1.3rem;
	letter-spacing: 0;
}

.stepper .value {
	width: 24px;
	text-align: center;
}

.note {
	margin: 4px 0 0;
	font-size: 0.85rem;
	color: var(--muted);
}

.join {
	display: flex;
	gap: 8px;
}

.join .field {
	flex: 1;
	min-width: 0;
}

.join .btn {
	width: 96px;
}

.link {
	align-self: center;
	padding: 12px;
	color: var(--link);
}

.lobby-foot {
	padding: 10px 12px calc(12px + env(safe-area-inset-bottom));
	background: var(--panel);
	border-top: 1px solid var(--rule);
	display: flex;
	flex-direction: column;
}

.lobby-foot .btn {
	width: 100%;
}
</style>
