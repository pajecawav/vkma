import { load } from "cheerio";

interface MenuNode {
	title: string;
	url: string;
	children: Record<string, MenuNode>;
}

export function methodPages(menu: MenuNode) {
	const groups = menu.children["dev"]?.children["methods"]?.children["rest"]?.children;
	if (!groups) {
		throw new Error("Missing OK REST menu");
	}
	const pages = Object.values(groups).flatMap(group => Object.values(group.children));
	const names = new Set<string>();
	for (const { title, url } of pages) {
		const group = title.slice(0, title.lastIndexOf("."));
		if (
			!/^\w+(?:\.\w+)+$/.test(title) ||
			url !== `/dev/methods/rest/${group}/${title}` ||
			names.has(title)
		) {
			throw new Error(`Unexpected OK method: ${title} (${url})`);
		}
		names.add(title);
	}
	if (pages.length < 194) {
		throw new Error(
			`Incomplete REST index (${pages.length} entries); review upstream removals`,
		);
	}
	// The payment callback is a notification to an app server, not a request.
	return pages
		.filter(page => !page.title.startsWith("callbacks."))
		.toSorted((a, b) => a.title.localeCompare(b.title, "en"));
}

interface Parameter {
	type: "string" | "number" | "integer" | "boolean";
	enum?: string[];
	"x-ok-type": string;
	"x-ok-csv"?: boolean;
	"x-ok-values"?: string[];
}

function parameter(key: string, label: string, hint: string, limitedFields?: string[]): Parameter {
	// The popup describes a list's *element*, not the serialized parameter.
	// Some popup values are Java class names or example objects, not enums.
	const data: unknown = hint.startsWith("[") ? JSON.parse(hint) : undefined;
	const choices =
		limitedFields ??
		(Array.isArray(data) && data.every(v => typeof v === "string") ? data : undefined);
	const csv = label.endsWith("[]") || key === "fields";
	const type = /^(int|integer|long)$/i.test(label)
		? "integer"
		: /^(float|double)$/i.test(label)
			? "number"
			: /^boolean$/i.test(label)
				? "boolean"
				: "string";
	return {
		type,
		"x-ok-type": label,
		...(csv
			? {
					"x-ok-csv": true,
					...(choices && {
						"x-ok-values":
							key === "fields" ? choices.map(v => v.toLowerCase()) : choices,
					}),
				}
			: choices && { enum: choices }),
	};
}

export function extractRequest(method: string, html: string) {
	const $ = load(html);
	// Cross-check the table against the site's request calculator. Parse only
	// its literal parameter list; never execute code from the documentation.
	const calculator = html.match(/var calc_params = "([^"]+)"/)?.[1]?.split("&") ?? [];
	const [name, protection, ...keys] = calculator;
	const session = protection?.match(
		/^method_protection=SESSION_(REQUIRED|OPTIONAL|PROHIBITED)$/,
	)?.[1];
	if ($("h3").first().text().trim() !== method || name !== `method=${method}` || !session) {
		throw new Error(`Unexpected OK documentation page for ${method}`);
	}
	const rows = $("table")
		.filter((_, table) => $(table).find("th").eq(1).text().trim() === "Обязательный")
		.first()
		.find("tbody > tr");
	if (rows.length !== keys.length) {
		throw new Error(`${method}: calculator and table disagree on parameter count`);
	}
	const required: string[] = [];
	const properties: Record<string, Parameter> = {};
	for (const [i, row] of rows.toArray().entries()) {
		const cells = $(row).children("td");
		const key = cells.eq(0).text().trim();
		const mandatory = cells.eq(1).text().trim();
		const info = cells.eq(2).find(".type");
		const label = info.text().trim();
		// The calculator turns the literal property name "on" into true.
		const expected =
			method === "market.pin" && key === "on" && keys[i] === "true=" ? "on=" : keys[i];
		if (
			!/^\w+$/.test(key) ||
			key in properties ||
			expected !== `${key}=` ||
			!["Да", "Нет"].includes(mandatory) ||
			!label
		) {
			throw new Error(`${method}: unexpected parameter at row ${i + 1}: ${key}`);
		}
		if (mandatory === "Да") {
			required.push(key);
		}
		let fields: string[] | undefined;
		if (method === "users.getCurrentUser" && key === "fields") {
			// This method explicitly narrows the shared UserInfoField enum.
			fields = $("p")
				.filter((_, p) => $(p).text().includes("ограниченный набор полей"))
				.next("ul")
				.find("li")
				.toArray()
				.map(li => $(li).text().trim());
			if (!fields.includes("UID")) {
				throw new Error("Missing current user field list");
			}
		}
		properties[key] = parameter(key, label, info.attr("data-json")?.trim() ?? "", fields);
	}
	const notes = $("h3").first().parent().text().replace(/\s+/g, " ");
	return {
		type: "object",
		"x-ok-session": session,
		...(/метод (?:является )?устар/i.test(notes) && { deprecated: true }),
		...(notes.includes("только приложениям из белого списка") && { "x-ok-allowlist": true }),
		required: ["method", "params"],
		properties: {
			method: { const: method },
			params: { type: "object", properties, required },
		},
	};
}
