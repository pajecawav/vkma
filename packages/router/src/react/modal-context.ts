import { createContext } from "react";

/** Entry-scoped snapshot; the VKUI host provides it without leaking into hooks. */
export const ModalPropsContext = createContext<{ props: unknown } | null>(null);
