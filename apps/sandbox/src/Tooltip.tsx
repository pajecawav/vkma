import { Tooltip as VKTooltip, type TooltipProps } from "@vkontakte/vkui";
import {
	createContext,
	useContext,
	useEffect,
	useId,
	useRef,
	useState,
	type ReactNode,
} from "react";

// undefined: first hover, null: short gap between buttons.
function useTooltipGroup() {
	const [active, setActive] = useState<{ id: string; instant: boolean } | null>();
	// A tap can synthesize both mouseover and focus. Track the actual input
	// rather than disabling mouse and keyboard hints on a touchscreen laptop.
	const [touch, setTouch] = useState(false);
	useEffect(() => {
		function pointer(event: PointerEvent) {
			setTouch(event.pointerType === "touch");
			if (event.pointerType === "touch" && event.type === "pointerdown") {
				setActive(undefined);
			}
		}
		function keyboard(event: KeyboardEvent) {
			// Escape restores focus to the tapped opener, not a new Tab stop.
			if (event.key === "Tab") {
				setTouch(false);
			}
		}
		window.addEventListener("pointerover", pointer, true);
		window.addEventListener("pointerdown", pointer, true);
		window.addEventListener("keydown", keyboard, true);
		return () => {
			window.removeEventListener("pointerover", pointer, true);
			window.removeEventListener("pointerdown", pointer, true);
			window.removeEventListener("keydown", keyboard, true);
		};
	}, []);
	useEffect(() => {
		if (active === null) {
			const timer = window.setTimeout(() => setActive(undefined), 400);
			return () => window.clearTimeout(timer);
		}
	}, [active]);
	return { active, setActive, touch };
}

const Group = createContext<ReturnType<typeof useTooltipGroup> | null>(null);

export function TooltipProvider({ children }: { children: ReactNode }) {
	const group = useTooltipGroup();
	return <Group.Provider value={group}>{children}</Group.Provider>;
}

export function Tooltip({
	held,
	allowTap,
	...props
}: Pick<TooltipProps, "children" | "description"> & { held?: boolean; allowTap?: boolean }) {
	const { active, setActive, touch } = useContext(Group)!;
	const id = useId();
	const mounted = useRef(false);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			setActive(current => (current?.id === id ? null : current));
		};
	}, [id, setActive]);

	const shown = active?.id === id;
	// Keep VKUI's animationend for cleanup, even when switching instantly.
	const instant = active && (!shown || active.instant);
	return (
		<VKTooltip
			{...props}
			shown={held || shown}
			placement={touch ? "top" : undefined}
			hoverDelay={[active === undefined ? 200 : 0, 100]}
			onShownChange={next => {
				// VKUI's pending hover can fire after a click removed the button.
				if (!mounted.current || (next && touch && !allowTap)) {
					return;
				}
				setActive(current => {
					if (next) {
						return current?.id === id
							? current
							: { id, instant: current !== undefined };
					}
					// A delayed leave from the previous button must not close its successor.
					return current?.id === id ? null : current;
				});
			}}
			style={instant ? { animationDuration: "0s" } : undefined}
		/>
	);
}
