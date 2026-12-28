// Current user permissions from dev.vk.ru/ru/bridge/VKWebAppGetAuthToken.
// Suggestions only: clients can accept experimental permissions.
export const authScopes = [
	"friends",
	"photos",
	"video",
	"stories",
	"pages",
	"status",
	"wall",
	"docs",
	"groups",
	"stats",
	"group_messages",
	"market",
];

export function scopeChoices(value: string) {
	const parts = value.split(",").map(part => part.trim());
	const query = parts.pop()!.toLowerCase();
	return authScopes
		.filter(scope => !parts.includes(scope) && scope.startsWith(query))
		.map(scope => [...parts, scope].join(","));
}
