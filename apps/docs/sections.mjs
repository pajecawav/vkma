// The sidebar and llms.txt share this file: src/lib/navigation.ts renders the
// sidebar from it, scripts/ai-endpoints.mjs renders llms.txt /
// llms-full.txt. Keep the two consumers in sync by editing this file only.
//
// Packages are TOP-LEVEL sidebar entries in this order — each directory
// becomes a collapsed group of its pages (page order comes from the
// `sidebar.order` frontmatter field). START drives the llms.txt heading
// over the root pages; in the sidebar the start page is a plain link.
export const SITE = "https://vkma.dev";

export const START = {
	label: "Быстрый старт",
	translations: { en: "Quick start" },
};

export const PACKAGES = [
	"create-app",
	"bridge",
	"router",
	"vkui-bridge",
	"devtools",
	"deploy",
	"tunnel",
	"bridge-schema",
	"api-schema",
];
