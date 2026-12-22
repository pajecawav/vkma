import bridge from "@vkma.dev/bridge";
import { loadBest, saveBest } from "./storage";
import "./style.css";

const duration = 10_000;
const target = document.querySelector<HTMLButtonElement>("#target")!;
const ring = document.querySelector<SVGCircleElement>("#ring")!;
const seconds = document.querySelector("#seconds")!;
const points = document.querySelector("#score")!;
const record = document.querySelector("#best")!;
const hint = document.querySelector("#hint")!;

let score = 0;
let best = 0;
let canSave = false;
let remaining = duration;
let deadline = 0;
let frame = 0;
let replayAt = 0;
let hiddenByVK = false;

// Start playing immediately, even while VK is connecting.
void init().catch(error => console.warn("Не удалось синхронизировать рекорд", error));

async function init() {
	if (!bridge.isStandalone()) {
		// VKWebAppInit must be the first message sent to VK.
		const { result } = await bridge.send("VKWebAppInit", undefined, { timeout: 4000 });
		if (!result) {
			throw new Error("VKWebAppInit failed");
		}
	}

	// Never overwrite an unknown record if the read failed.
	const saved = await loadBest();
	canSave = true;
	best = Math.max(best, saved);
	record.textContent = String(best);
	if (best > saved) {
		await saveBest(best);
	}
}

function finish() {
	deadline = 0;
	// Ignore a few stray taps at the end of a round.
	replayAt = performance.now() + 700;
	hint.textContent = "Время вышло! Жми ещё раз";
	if (score > best) {
		best = score;
		record.textContent = String(best);
		hint.textContent = "Новый рекорд! Жми ещё раз";
		if (canSave) {
			void saveBest(best).catch(error => console.warn("Рекорд не сохранён", error));
		}
	}
}

function updateTime() {
	remaining = Math.max(0, deadline - performance.now());
	seconds.textContent = (Math.ceil(remaining / 100) / 10).toFixed(1).replace(".", ",");
	ring.style.strokeDashoffset = String(1 - remaining / duration);
	if (remaining === 0) {
		finish();
	}
}

function tick() {
	updateTime();
	if (remaining > 0) {
		frame = requestAnimationFrame(tick);
	}
}

function pause() {
	if (!deadline) {
		return;
	}
	cancelAnimationFrame(frame);
	updateTime();
	deadline = 0;
	if (remaining > 0) {
		hint.textContent = "Пауза. Жми, чтобы продолжить";
	}
}

bridge.subscribe(({ detail }) => {
	if (detail.type === "VKWebAppViewHide") {
		hiddenByVK = true;
		pause();
	} else if (detail.type === "VKWebAppViewRestore") {
		hiddenByVK = false;
	}
});
document.addEventListener("visibilitychange", () => {
	if (document.hidden) {
		pause();
	}
});

target.addEventListener("keydown", event => {
	if (event.repeat && event.key === "Enter") {
		event.preventDefault();
	}
});

target.addEventListener("click", () => {
	const now = performance.now();
	if (document.hidden || hiddenByVK || now < replayAt || (deadline && now >= deadline)) {
		return;
	}
	if (!deadline) {
		if (remaining === 0) {
			score = 0;
			remaining = duration;
		}
		deadline = now + remaining;
		hint.textContent = "Быстрее!";
		frame = requestAnimationFrame(tick);
	}
	points.textContent = String(++score);
	if (matchMedia("(prefers-reduced-motion: no-preference)").matches) {
		const point = document.createElement("span");
		point.className = "point";
		point.textContent = "+1";
		point.setAttribute("aria-hidden", "true");
		target.append(point);
		setTimeout(() => point.remove(), 500);
	}
});
