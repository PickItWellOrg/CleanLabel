type SendPasswordReset = (request: {
	email: string;
	redirectTo: string;
}) => Promise<{ error: unknown }>;

export async function requestReset(
	email: string,
	redirectTo: string,
	send: SendPasswordReset,
): Promise<boolean> {
	try {
		const { error } = await send({ email, redirectTo });
		return !error;
	} catch {
		return false;
	}
}
