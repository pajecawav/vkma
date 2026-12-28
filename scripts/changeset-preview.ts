import { styleText } from "node:util";
import { getReleasePlan } from "@changesets/get-release-plan";

const { changesets, releases } = await getReleasePlan(process.cwd());
const notes = new Map(changesets.map(change => [change.id, change.summary]));
const pending = releases.filter(release => release.type !== "none");

if (!pending.length) {
	console.log("No pending releases.");
}

for (const release of pending) {
	const { name, oldVersion, newVersion, type } = release;
	console.log(
		`\n${styleText("bold", name)}  ${oldVersion} → ${styleText("green", newVersion)}  ${styleText("dim", type)}`,
	);
	if (!release.changesets.length) {
		console.log("  - Updated workspace dependencies.");
	}
	for (const id of release.changesets) {
		const summary = notes.get(id) || `.changeset/${id}.md`;
		console.log(`  - ${summary.replaceAll("\n", "\n    ")}`);
	}
}
