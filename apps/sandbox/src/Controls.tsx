import { ModalPageSurface, useNavigator } from "@vkma.dev/router/preset";
import { Icon20ListArrowLeftDownOutline } from "@vkontakte/icons";
import { Flex, IconButton, ModalPageHeader, PanelHeaderClose } from "@vkontakte/vkui";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Tooltip } from "./Tooltip";

export function Tool({
	label,
	icon: Icon,
	onClick,
	active,
	disabled,
}: {
	label: string;
	icon: ComponentType;
	onClick: () => void;
	active?: boolean;
	disabled?: boolean;
}) {
	const timer = useRef<number | undefined>(undefined);
	const consumed = useRef(false);
	const [held, setHeld] = useState(false);
	useEffect(() => () => clearTimeout(timer.current), []);
	function release() {
		clearTimeout(timer.current);
		setHeld(false);
	}
	return (
		<Tooltip description={label} held={held}>
			<IconButton
				className="tool"
				label={label}
				onPointerDown={event => {
					consumed.current = false;
					if (event.pointerType === "touch" && event.isPrimary && !disabled) {
						timer.current = window.setTimeout(() => {
							consumed.current = true;
							setHeld(true);
						}, 500);
					}
				}}
				onPointerUp={release}
				onPointerCancel={release}
				onClick={event => {
					// A long press can still deliver a click after pointerup.
					if (!consumed.current || event.detail === 0) {
						onClick();
					}
				}}
				disabled={disabled}
				aria-pressed={active}
			>
				<Icon />
			</IconButton>
		</Tooltip>
	);
}

export interface TreeWrap {
	enabled: boolean;
	toggle: () => void;
}

export function WrapTool({ enabled, toggle }: TreeWrap) {
	return (
		<Tool
			label="Перенос строк"
			icon={Icon20ListArrowLeftDownOutline}
			active={enabled}
			onClick={toggle}
		/>
	);
}

export function Sheet({
	title,
	children,
	writing,
}: {
	title: string;
	children: ReactNode;
	writing?: boolean;
}) {
	const navigator = useNavigator();
	return (
		<ModalPageSurface
			aria-label={title}
			hideCloseButton
			preventClose={writing}
			dynamicContentHeight
			header={
				<ModalPageHeader
					after={
						<PanelHeaderClose
							disabled={writing}
							onClick={() => navigator.hideModal()}
						/>
					}
				>
					{title}
				</ModalPageHeader>
			}
		>
			<Flex direction="column" gap={16} padding={16}>
				{children}
			</Flex>
		</ModalPageSurface>
	);
}
