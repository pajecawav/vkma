const viewer = document.querySelector<HTMLDialogElement>(".shot-viewer")!;
const canvas = viewer.querySelector<HTMLElement>(".shot-canvas")!;
const caption = viewer.querySelector<HTMLElement>(".shot-tools span")!;
const [prev, next, dismiss] = viewer.querySelectorAll("button");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function arrows(event: KeyboardEvent, move: (step: number) => void) {
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
		return;
	}
	if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
		event.preventDefault();
		move(event.key === "ArrowRight" ? 1 : -1);
	}
}

for (const gallery of document.querySelectorAll<HTMLElement>(".shots")) {
	const strip = gallery.querySelector<HTMLElement>(".shot-strip")!;
	const links = [...strip.querySelectorAll("a")];
	const labels = [...gallery.querySelectorAll("button")];
	const wrap = (i: number) => (i + links.length) % links.length;

	function select(i: number, smooth = true) {
		strip.scrollTo({
			left: i * strip.clientWidth,
			behavior: smooth && !reduced.matches ? "smooth" : "instant",
		});
	}

	// Native scroll snapping handles touch and trackpads. Keep just the
	// visible screenshot in the tab order, including after history restore.
	let active = -1;
	function sync() {
		const visible = Math.round(strip.scrollLeft / strip.clientWidth);
		const current = labels[visible];
		if (!current || active === visible) {
			return;
		}
		const from = labels[active]?.querySelector(".shot-segment")?.getBoundingClientRect();
		labels.forEach((button, i) => {
			button.setAttribute("aria-pressed", String(i === visible));
			links[i].tabIndex = i === visible ? 0 : -1;
		});
		if (from && !reduced.matches) {
			const to = current.getBoundingClientRect();
			current.querySelector(".shot-segment")!.animate(
				[
					{
						transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scaleX(${from.width / to.width})`,
					},
					{ transform: "none" },
				],
				{ duration: 220, easing: "cubic-bezier(.23,1,.32,1)" },
			);
		}
		active = visible;
	}
	if (labels.length) {
		sync();
		strip.addEventListener("scroll", sync);
		labels.forEach((button, i) => {
			button.addEventListener("click", () => select(i));
			button.addEventListener("keydown", event =>
				arrows(event, step => {
					const target = wrap(i + step);
					labels[target].focus();
					select(target);
				}),
			);
		});
	}

	function openViewer(index: number) {
		let image: HTMLImageElement;
		let closing = false;

		// Measure again on dismissal: the reader may have changed slides,
		// panned the enlarged image or rotated the device.
		function thumbnailTransform() {
			const thumb = links[index].querySelector("img")!.getBoundingClientRect();
			const full = image.getBoundingClientRect();
			return `translate(${thumb.x - full.x}px, ${thumb.y - full.y}px) scale(${thumb.width / full.width})`;
		}

		function show(step: number) {
			if (closing) {
				return;
			}
			index = wrap(index + step);
			select(index, false);
			caption.textContent = labels[index]?.textContent ?? "";
			const thumb = links[index].querySelector("img")!;
			image = thumb.cloneNode() as HTMLImageElement;
			image.loading = "eager";
			// A clone of a lazy image can still have zero size in this turn.
			image.addEventListener("load", event => {
				if (closing || !viewer.open || event.target !== image) {
					return;
				}
				canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2;
				canvas.scrollTop = 0;
				if (step || reduced.matches) {
					return;
				}
				image.animate([{ transform: thumbnailTransform() }, { transform: "none" }], {
					duration: 260,
					easing: "cubic-bezier(.23,1,.32,1)",
				});
			});
			canvas.replaceChildren(image);
		}

		function collapse(event: Event) {
			event.preventDefault();
			if (closing) {
				return;
			}
			closing = true;
			if (reduced.matches || !image.naturalWidth) {
				viewer.close();
				return;
			}
			// A second click during expansion should reverse from the current frame.
			const start = getComputedStyle(image).transform;
			for (const animation of image.getAnimations()) {
				animation.cancel();
			}
			viewer.classList.add("closing");
			const shrink = image.animate(
				[{ transform: start }, { transform: thumbnailTransform() }],
				{ duration: 200, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
			);
			shrink.addEventListener("finish", () => viewer.close());
		}

		// One native dialog serves all the figures on this page.
		const controls = new AbortController();
		const { signal } = controls;
		dismiss.addEventListener("click", collapse, { signal });
		canvas.addEventListener("click", collapse, { signal });
		viewer.addEventListener("cancel", collapse, { signal });
		prev.hidden = next.hidden = links.length === 1;
		if (links.length > 1) {
			prev.addEventListener("click", () => show(-1), { signal });
			next.addEventListener("click", () => show(1), { signal });
			viewer.addEventListener(
				"keydown",
				event => {
					if (event.target !== canvas) {
						arrows(event, show);
					}
				},
				{ signal },
			);
		}
		viewer.addEventListener(
			"close",
			() => {
				controls.abort();
				viewer.classList.remove("closing");
				canvas.replaceChildren();
				links[index].focus({ preventScroll: true });
			},
			{ once: true },
		);
		viewer.showModal();
		show(0);
	}

	links.forEach((link, i) => {
		link.addEventListener("click", event => {
			if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
				return;
			}
			event.preventDefault();
			openViewer(i);
		});
	});
}
