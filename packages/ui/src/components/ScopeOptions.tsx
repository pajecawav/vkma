import { scopeChoices } from "../lib/scopes.ts";

export function ScopeOptions({ id, value }: { id: string; value: string }) {
	return (
		<datalist id={id}>
			{scopeChoices(value).map(scope => (
				<option key={scope} value={scope} />
			))}
		</datalist>
	);
}
