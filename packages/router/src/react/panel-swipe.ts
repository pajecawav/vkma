/** Per-router in-app gesture controls. No native manager (or VKUI) dependency. */
const stores = new WeakMap<object, ReturnType<typeof createStore>>();
function createStore() {
	const requests = new Map<symbol, boolean>();
	const listeners = new Set<() => void>();
	return {
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getSnapshot: () => !Array.from(requests.values()).includes(false),
		register(enabled: boolean) {
			const token = Symbol();
			requests.set(token, enabled);
			listeners.forEach(listener => listener());
			return () => {
				requests.delete(token);
				listeners.forEach(listener => listener());
			};
		},
	};
}
export function panelSwipeStore(router: object) {
	let store = stores.get(router);
	if (!store) {
		store = createStore();
		stores.set(router, store);
	}
	return store;
}
