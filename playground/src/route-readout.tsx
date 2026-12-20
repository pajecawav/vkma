import { useRouter, useRouterState } from "@tanstack/react-router";
import type { ReactElement } from "react";

export function RouteReadout(): ReactElement {
	const router = useRouter();
	const { href } = useRouterState({ select: state => state.location });
	const visibleHref = router.history.location.href;
	const position = router.history.location.state.__TSR_index;

	return (
		<dl className="route-readout" aria-label="Состояние навигации">
			<div>
				<dt>Адрес</dt>
				<dd>
					<code>#{visibleHref}</code>
				</dd>
			</div>
			{href !== visibleHref && (
				<div>
					<dt>Маршрут</dt>
					<dd>
						<code>{href}</code>
					</dd>
				</div>
			)}
			<div>
				<dt>Индекс истории</dt>
				<dd>{position}</dd>
			</div>
		</dl>
	);
}
