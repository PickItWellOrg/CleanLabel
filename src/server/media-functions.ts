import { createServerFn } from "@tanstack/react-start";
import { getMediaOrigin } from "#/utils/r2.server";

export const getMediaOriginFn = createServerFn({ method: "GET" }).handler(() =>
	getMediaOrigin(),
);
