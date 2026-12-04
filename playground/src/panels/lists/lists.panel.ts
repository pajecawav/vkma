import { notFound } from "@tanstack/react-router";
import { defineView, modalProps } from "@vkma.dev/router/preset";
import { lazy } from "react";
import { findList, type ListFilter } from "../../store";
import { DeleteListPopout } from "./delete.ui";

export const listsView = defineView("lists");

export const listsPanel = listsView.panel(
	"index",
	{
		validateSearch: (search: Record<string, unknown>): { filter?: ListFilter } => {
			const filter = search["filter"];
			return filter === "all" || filter === "mine" || filter === "shared" ? { filter } : {};
		},
	},
	() => import("./lists.ui"),
);

export type TaskFilter = "all" | "active" | "done";

export const listPanel = listsView.panel(
	"list/$id",
	{
		beforeLoad: ({ params }: { params: { id: string } }) => {
			if (findList(params.id) === undefined) {
				throw notFound();
			}
		},
		validateSearch: (search: Record<string, unknown>): { tasks?: TaskFilter } => {
			const tasks = search["tasks"];
			return tasks === "active" || tasks === "done" ? { tasks } : {};
		},
		modals: {
			add: lazy(() => import("./add-task.ui")),
			edit: lazy(() => import("./edit.ui")),
			members: {
				component: lazy(() => import("./members.ui")),
				modals: {
					invite: lazy(() => import("./invite.ui")),
					share: {
						component: lazy(() => import("./share.ui")),
						props: modalProps<{ note?: string }>(),
					},
				},
			},
		},
		popouts: { delete: DeleteListPopout },
	},
	() => import("./list.ui"),
);

export const taskPanel = listsView.panel(
	"list/$id/task/$taskId",
	{
		beforeLoad: ({ params }: { params: { id: string; taskId: string } }) => {
			if (!findList(params.id)?.tasks.some(task => task.id === params.taskId)) {
				throw notFound();
			}
		},
	},
	() => import("./task.ui"),
);
