import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	useSyncExternalStore,
} from "react";
import {
	readBrowsePreference,
	reconcileBrowsePreference,
	setBrowsePreference,
	subscribeBrowsePreference,
} from "#/lib/browse-preference";
import {
	userExcludedIngredientsQueryOptions,
	userFavoriteProductsQueryOptions,
} from "#/queries/profile-queries";
import { toggleFavoriteProduct } from "#/server/profile-functions";

const EMPTY_SET: ReadonlySet<string> = new Set();
const NOOP_UNSUBSCRIBE = () => {};
const FAVORITES_QUERY_KEY = userFavoriteProductsQueryOptions().queryKey;

type ToggleFavoriteFn = (opts: {
	data: { productId: string };
}) => Promise<unknown>;

class FavoritesStore {
	private serverIds: ReadonlySet<string> = EMPTY_SET;
	private lastDataRef: unknown = undefined;
	private optimistic = new Map<string, boolean>();
	private pendingSeq = new Map<string, number>();
	private listenersByProductId = new Map<string, Set<() => void>>();
	private lastKnownValues = new Map<string, boolean>();

	constructor(private readonly queryClient: QueryClient) {}

	private refreshServerIds(): void {
		const data =
			this.queryClient.getQueryData<readonly { id: string }[]>(
				FAVORITES_QUERY_KEY,
			);
		if (data !== this.lastDataRef) {
			this.lastDataRef = data;
			this.serverIds = data?.length
				? new Set(data.map((item) => item.id))
				: EMPTY_SET;
		}
	}

	getIsFavorited = (productId: string): boolean => {
		this.refreshServerIds();
		const override = this.optimistic.get(productId);
		if (override !== undefined) return override;
		return this.serverIds.has(productId);
	};

	subscribeProduct = (
		productId: string,
		listener: () => void,
	): (() => void) => {
		let listeners = this.listenersByProductId.get(productId);
		if (!listeners) {
			listeners = new Set();
			this.listenersByProductId.set(productId, listeners);
		}
		listeners.add(listener);
		if (!this.lastKnownValues.has(productId)) {
			this.lastKnownValues.set(productId, this.getIsFavorited(productId));
		}
		return () => {
			listeners?.delete(listener);
			if (listeners?.size === 0) {
				this.listenersByProductId.delete(productId);
				this.lastKnownValues.delete(productId);
			}
		};
	};

	private notifyProduct(productId: string): void {
		const listeners = this.listenersByProductId.get(productId);
		if (!listeners || listeners.size === 0) return;
		const nextValue = this.getIsFavorited(productId);
		const prevValue = this.lastKnownValues.get(productId);
		if (prevValue === nextValue) return;
		this.lastKnownValues.set(productId, nextValue);
		for (const listener of listeners) {
			listener();
		}
	}

	syncFromQueryCache = (): void => {
		this.refreshServerIds();
		for (const productId of this.listenersByProductId.keys()) {
			this.notifyProduct(productId);
		}
	};

	toggle = async (
		productId: string,
		isSignedIn: boolean,
		toggleFavoriteFn: ToggleFavoriteFn,
	): Promise<void> => {
		if (!isSignedIn) return;
		const seq = (this.pendingSeq.get(productId) ?? 0) + 1;
		this.pendingSeq.set(productId, seq);

		const nextFavorited = !this.getIsFavorited(productId);
		this.optimistic.set(productId, nextFavorited);
		this.notifyProduct(productId);

		try {
			await toggleFavoriteFn({ data: { productId } });
			await this.queryClient.invalidateQueries({
				queryKey: FAVORITES_QUERY_KEY,
			});
		} catch (error) {
			console.error("Failed to toggle favorite", error);
		} finally {
			if (this.pendingSeq.get(productId) === seq) {
				this.pendingSeq.delete(productId);
				this.optimistic.delete(productId);
				this.notifyProduct(productId);
			}
		}
	};
}

interface FavoritesContextValue {
	isSignedIn: boolean;
	store: FavoritesStore | null;
	toggleFavorite: (productId: string) => Promise<void>;
}

const FALLBACK_FAVORITES_CONTEXT: FavoritesContextValue = {
	isSignedIn: false,
	store: null,
	toggleFavorite: async () => {},
};

const FavoritesContext = createContext<FavoritesContextValue>(
	FALLBACK_FAVORITES_CONTEXT,
);
const ExcludedIngredientsContext =
	createContext<ReadonlySet<string>>(EMPTY_SET);

interface BrowseFilter {
	ready: boolean;
	browseUserId?: string;
	setHideFlagged: (enabled: boolean) => void;
}

const BrowseFilterContext = createContext<BrowseFilter | null>(null);

export function useBrowseFilter() {
	const filter = useContext(BrowseFilterContext);
	if (!filter) throw new Error("Missing UserProductPreferencesProvider");
	return filter;
}

export function UserProductPreferencesProvider({
	userId,
	children,
}: {
	userId: string;
	children: ReactNode;
}) {
	const isSignedIn = Boolean(userId);
	const queryClient = useQueryClient();
	const toggleFavoriteFn = useServerFn(toggleFavoriteProduct);
	const [favoritesStore] = useState(() => new FavoritesStore(queryClient));

	const { data: excludedIngredients, isPending } = useQuery(
		userExcludedIngredientsQueryOptions(userId),
	);
	const hideFlagged = useSyncExternalStore(
		subscribeBrowsePreference,
		() => readBrowsePreference(userId),
		() => undefined,
	);
	const exclusionCount = excludedIngredients?.length;
	useEffect(() => {
		reconcileBrowsePreference(userId, exclusionCount);
	}, [userId, exclusionCount]);

	const browseFilter = useMemo<BrowseFilter>(
		() => ({
			ready: hideFlagged !== undefined && (!hideFlagged || !isPending),
			browseUserId: hideFlagged && exclusionCount !== 0 ? userId : undefined,
			setHideFlagged: (enabled) => setBrowsePreference(userId, enabled),
		}),
		[userId, hideFlagged, isPending, exclusionCount],
	);

	useQuery({
		...userFavoriteProductsQueryOptions(),
		enabled: isSignedIn,
	});

	useEffect(() => {
		favoritesStore.syncFromQueryCache();
		return queryClient.getQueryCache().subscribe((event) => {
			if (event.query.queryKey[0] === FAVORITES_QUERY_KEY[0]) {
				favoritesStore.syncFromQueryCache();
			}
		});
	}, [favoritesStore, queryClient]);

	const excludedIngredientIds = useMemo<ReadonlySet<string>>(() => {
		if (!excludedIngredients?.length) return EMPTY_SET;
		return new Set(excludedIngredients.map((item) => item.id));
	}, [excludedIngredients]);

	const toggleFavorite = useCallback(
		(productId: string) =>
			favoritesStore.toggle(productId, isSignedIn, toggleFavoriteFn),
		[favoritesStore, isSignedIn, toggleFavoriteFn],
	);

	const favoritesValue = useMemo<FavoritesContextValue>(
		() => ({
			isSignedIn,
			store: favoritesStore,
			toggleFavorite,
		}),
		[isSignedIn, favoritesStore, toggleFavorite],
	);

	return (
		<ExcludedIngredientsContext value={excludedIngredientIds}>
			<BrowseFilterContext value={browseFilter}>
				<FavoritesContext value={favoritesValue}>{children}</FavoritesContext>
			</BrowseFilterContext>
		</ExcludedIngredientsContext>
	);
}

export function useIsProductFavorited(productId: string): boolean {
	const { store } = useContext(FavoritesContext);
	const subscribe = useCallback(
		(onStoreChange: () => void) =>
			store
				? store.subscribeProduct(productId, onStoreChange)
				: NOOP_UNSUBSCRIBE,
		[store, productId],
	);
	const getSnapshot = useCallback(
		() => (store ? store.getIsFavorited(productId) : false),
		[store, productId],
	);

	return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useFavoritesActions(): {
	isSignedIn: boolean;
	toggleFavorite: (productId: string) => Promise<void>;
} {
	const { isSignedIn, toggleFavorite } = useContext(FavoritesContext);
	return useMemo(
		() => ({ isSignedIn, toggleFavorite }),
		[isSignedIn, toggleFavorite],
	);
}

export function useExcludedIngredientIds(): ReadonlySet<string> {
	return useContext(ExcludedIngredientsContext);
}

export function useHasExcludedIngredient(
	ingredientIds?: readonly string[],
): boolean {
	const excludedIngredientIds = useContext(ExcludedIngredientsContext);
	if (!ingredientIds?.length || excludedIngredientIds.size === 0) {
		return false;
	}
	return ingredientIds.some((id) => excludedIngredientIds.has(id));
}
