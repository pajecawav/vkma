import { ModalPageSurface, useNavigator } from "@vkma.dev/router/preset";
import { Icon20ListArrowLeftDownOutline } from "@vkontakte/icons";
import { Flex, IconButton, ModalPageHeader, PanelHeaderClose } from "@vkontakte/vkui";
import type { ComponentType, ReactNode } from "react";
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
	return (
		<Tooltip description={label}>
			<IconButton
				className="tool"
				label={label}
				onClick={onClick}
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
