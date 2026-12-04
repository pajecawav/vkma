import { useNavigator } from "@vkma.dev/router/preset";
import { Button, FormItem, FormLayoutGroup, Input, Textarea } from "@vkontakte/vkui";
import { useEffect, useId, useRef, useState, type ReactElement } from "react";

interface ItemFormProps {
	title?: string;
	details?: string;
	detailsLabel: string;
	placeholder: string;
	submitLabel: string;
	onDirtyChange?: (dirty: boolean) => void;
	onSave: (title: string, details: string) => void;
}

export function ItemForm({
	title = "",
	details = "",
	detailsLabel,
	placeholder,
	submitLabel,
	onDirtyChange,
	onSave,
}: ItemFormProps): ReactElement {
	const navigator = useNavigator();
	const titleId = useId();
	const detailsId = useId();
	const [draftTitle, setTitle] = useState(title);
	const [draftDetails, setDetails] = useState(details);
	const dirty = draftTitle !== title || draftDetails !== details;
	const confirmed = useRef(false);

	useEffect(() => {
		if (!dirty) {
			return;
		}
		return navigator.block(() => {
			if (!confirmed.current && !window.confirm("Выйти без сохранения?")) {
				return true;
			}
			confirmed.current = true;
			return false;
		});
	}, [dirty, navigator]);

	return (
		<form
			className="list-item-form"
			onSubmit={event => {
				event.preventDefault();
				if (draftTitle.trim() !== "") {
					confirmed.current = true;
					onDirtyChange?.(false);
					onSave(draftTitle.trim(), draftDetails.trim());
				}
			}}
		>
			<FormLayoutGroup mode="vertical">
				<FormItem top="Название" htmlFor={titleId} required>
					<Input
						id={titleId}
						value={draftTitle}
						placeholder={placeholder}
						required
						maxLength={100}
						onChange={event => {
							confirmed.current = false;
							setTitle(event.target.value);
							onDirtyChange?.(
								event.target.value !== title || draftDetails !== details,
							);
						}}
					/>
				</FormItem>
				<FormItem top={detailsLabel} htmlFor={detailsId}>
					<Textarea
						id={detailsId}
						value={draftDetails}
						rows={3}
						maxLength={500}
						onChange={event => {
							confirmed.current = false;
							setDetails(event.target.value);
							onDirtyChange?.(draftTitle !== title || event.target.value !== details);
						}}
					/>
				</FormItem>
				<FormItem>
					<Button size="l" stretched type="submit" disabled={draftTitle.trim() === ""}>
						{submitLabel}
					</Button>
				</FormItem>
			</FormLayoutGroup>
		</form>
	);
}
