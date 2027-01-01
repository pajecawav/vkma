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

	let active = -1;
	let indicator: Animation | undefined;
	function activate(index: number) {
		const current = labels[index];
		if (!current || active === index) {
			return;
		}
		const from = labels[active]?.querySelector(".shot-segment")?.getBoundingClientRect();
		indicator?.cancel();
		labels.forEach((button, i) => {
			button.setAttribute("aria-pressed", String(i === index));
			links[i].tabIndex = i === index ? 0 : -1;
		});
		if (from && !reduced.matches) {
			const to = current.getBoundingClientRect();
			indicator = current.querySelector(".shot-segment")!.animate(
				[
					{
						transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scaleX(${from.width / to.width})`,
					},
					{ transform: "none" },
				],
				{ duration: 160, easing: "cubic-bezier(.2,.65,.35,1)" },
			);
		}
		active = index;
	}

	// Native smooth scrolling takes longer for wider strips. Give tab clicks
	// a fixed duration and let touch and trackpad gestures take over at once.
	let frame: number | undefined;
	function stopSlide() {
		if (frame === undefined) {
			return;
		}
		cancelAnimationFrame(frame);
		frame = undefined;
		strip.style.scrollSnapType = "";
	}

	function select(index: number, smooth = true) {
		if (smooth && frame !== undefined && index === active) {
			return;
		}
		const width = strip.clientWidth;
		const start = width ? strip.scrollLeft / width : 0;
		activate(index);
		if (!smooth || reduced.matches || !width || start === index) {
			stopSlide();
			strip.scrollLeft = index * width;
			return;
		}
		if (frame !== undefined) {
			cancelAnimationFrame(frame);
		}
		strip.style.scrollSnapType = "none";
		const started = performance.now();
		const duration = Math.abs(index - start) > 1 ? 250 : 210;
		function step() {
			const t = Math.min(1, (performance.now() - started) / duration);
			const position = index + (start - index) * (1 - t) ** 2;
			strip.scrollLeft = position * strip.clientWidth;
			if (t === 1) {
				stopSlide();
			} else {
				frame = requestAnimationFrame(step);
			}
		}
		frame = requestAnimationFrame(step);
	}

	if (labels.length) {
		// Follow manual scrolling and history restoration. A click already
		// selected its target, so skip the tabs it passes along the way.
		const sync = () => {
			if (frame === undefined) {
				activate(Math.round(strip.scrollLeft / strip.clientWidth));
			}
		};
		const interrupt = () => {
			if (frame !== undefined) {
				stopSlide();
				// Before the first frame there won't be a scroll event to sync from.
				sync();
			}
		};
		sync();
		strip.addEventListener("scroll", sync);
		strip.addEventListener("pointerdown", interrupt);
		strip.addEventListener("wheel", interrupt, { passive: true });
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
			const clone = thumb.cloneNode() as HTMLImageElement;
			clone.loading = "eager";
			// A cached image can paint at full size before its load event fires.
			// Reveal, centre and start the zoom in the same turn.
			clone.hidden = true;
			image = clone;
			canvas.replaceChildren(clone);

			function reveal() {
				if (closing || !viewer.open || clone !== image) {
					return;
				}
				clone.hidden = false;
				canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2;
				canvas.scrollTop = 0;
				if (step || reduced.matches) {
					return;
				}
				image.animate([{ transform: thumbnailTransform() }, { transform: "none" }], {
					duration: 260,
					easing: "cubic-bezier(.23,1,.32,1)",
				});
			}
			if (clone.complete && clone.naturalWidth) {
				reveal();
			} else {
				clone.addEventListener("load", reveal, { once: true });
				clone.addEventListener("error", () => (clone.hidden = false), { once: true });
			}
		}

		function collapse(event: Event) {
			event.preventDefault();
			if (closing) {
				return;
			}
			closing = true;
			if (reduced.matches || image.hidden || !image.naturalWidth) {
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
