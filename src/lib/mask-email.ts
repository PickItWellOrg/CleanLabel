export function maskEmail(email: string): string {
	const trimmed = email.trim();
	const at = trimmed.indexOf("@");
	if (
		at <= 0 ||
		at === trimmed.length - 1 ||
		trimmed.indexOf("@", at + 1) !== -1
	) {
		return "***";
	}
	return `${trimmed[0]}***${trimmed.slice(at)}`;
}
