import handler from "@tanstack/react-start/server-entry";
import { compressResponseIfEligible } from "#/lib/http-compression.server";
import { paraglideMiddleware } from "#/paraglide/server.js";

export default {
	async fetch(req: Request): Promise<Response> {
		const response = await paraglideMiddleware(req, () => handler.fetch(req));
		return compressResponseIfEligible(req, response);
	},
};
