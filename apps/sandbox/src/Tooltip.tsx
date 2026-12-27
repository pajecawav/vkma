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
	useEffect(() => {
		if (active === null) {
			const timer = window.setTimeout(() => setActive(undefined), 400);
			return () => window.clearTimeout(timer);
		}
	}, [active]);
	return { active, setActive };
}

const Group = createContext<ReturnType<typeof useTooltipGroup> | null>(null);

export function TooltipProvider({ children }: { children: ReactNode }) {
	const group = useTooltipGroup();
	return <Group.Provider value={group}>{children}</Group.Provider>;
}

export function Tooltip(props: Pick<TooltipProps, "children" | "description">) {
	const { active, setActive } = useContext(Group)!;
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
			shown={shown}
			hoverDelay={[active === undefined ? 200 : 0, 100]}
			onShownChange={next => {
				// VKUI's pending hover can fire after a click removed the button.
				if (!mounted.current) {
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
