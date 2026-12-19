import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { and, eq, type SQL } from "drizzle-orm";
import { products } from "#/db/app-schema";
import { auth } from "#/lib/auth";

export function approvedProduct(productId: string): SQL | undefined {
	return and(eq(products.id, productId), eq(products.status, "approved"));
}

/**
 * Pass `undefined` for a missing product, so that it takes the same path and
 * sends the same headers as a hidden one.
 */
export async function canViewProduct(
	status: "pending_review" | "approved" | "rejected" | undefined,
): Promise<boolean> {
	if (status === "approved") {
		return true;
	}

	setResponseHeader("Cache-Control", "private, no-store");
	const session = await auth.api.getSession({
		headers: getRequest().headers,
	});
	return session?.user.role === "admin";
}
