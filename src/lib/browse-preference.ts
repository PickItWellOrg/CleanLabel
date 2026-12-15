const fallback = new Map<string, { enabled: boolean; saved: boolean }>();
const listeners = new Set<() => void>();

function storageKey(userId: string) {
	return `pickitwell:hideFlagged:${userId}`;
}

export function readBrowsePreference(userId: string): boolean {
	if (typeof window === "undefined") return false;
	const value = fallback.get(userId);
	// A failed write can leave a stale choice readable in storage.
	if (value && !value.saved) return value.enabled;
	try {
		return window.localStorage.getItem(storageKey(userId)) === "true";
	} catch {
		return value?.enabled ?? false;
	}
}

export function setBrowsePreference(userId: string, enabled: boolean): void {
	if (typeof window === "undefined") return;
	try {
		if (enabled) window.localStorage.setItem(storageKey(userId), "true");
		else window.localStorage.removeItem(storageKey(userId));
		fallback.set(userId, { enabled, saved: true });
	} catch {
		fallback.set(userId, { enabled, saved: false });
	}
	for (const notify of listeners) notify();
}

export function subscribeBrowsePreference(notify: () => void) {
	listeners.add(notify);
	return () => listeners.delete(notify);
}

export function reconcileBrowsePreference(
	userId: string,
	exclusionCount: number | undefined,
) {
	if (exclusionCount === 0 && readBrowsePreference(userId)) {
		setBrowsePreference(userId, false);
	}
}
