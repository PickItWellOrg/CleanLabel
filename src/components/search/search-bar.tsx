import { useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Separator } from "#/components/ui/separator";
import { SEARCH_TEXT_MAX } from "#/lib/input-limits";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

type SearchBarProps = {
	initialQuery?: string;
	className?: string;
	variant?: "default" | "hero";
	placeholder?: string;
	ariaLabel?: string;
	ariaDescribedBy?: string;
	showSubmitButton?: boolean;
	trailingSlot?: React.ReactNode;
	onSubmitQuery?: (query: string | undefined) => void;
	onChangeQuery?: (value: string) => void;
};

export function SearchBar({
	initialQuery = "",
	className = "",
	variant = "default",
	placeholder,
	ariaLabel,
	ariaDescribedBy,
	showSubmitButton = true,
	trailingSlot,
	onSubmitQuery,
	onChangeQuery,
}: SearchBarProps) {
	const navigate = useNavigate();
	const inputRef = useRef<HTMLInputElement>(null);
	const [searchQuery, setSearchQuery] = useState(initialQuery);
	const resolvedPlaceholder = placeholder ?? m.search_bar_placeholder();
	const resolvedAriaLabel = ariaLabel ?? m.search_bar_aria();

	const submitQuery = (nextQuery: string | undefined) => {
		if (onSubmitQuery) {
			onSubmitQuery(nextQuery);
			return;
		}
		navigate({
			to: "/app/search",
			search: (prev: Record<string, unknown>) => ({
				...prev,
				q: nextQuery,
			}),
		});
	};

	const handleSearchSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		inputRef.current?.blur();
		const trimmed = searchQuery.trim();
		submitQuery(trimmed ? trimmed : undefined);
	};

	const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const value = e.target.value;
		setSearchQuery(value);
		onChangeQuery?.(value);
	};

	const handleClear = () => {
		setSearchQuery("");
		onChangeQuery?.("");
		if (initialQuery.trim()) {
			submitQuery(undefined);
		}
	};

	const isHero = variant === "hero";

	const formFields = (
		<>
			{showSubmitButton ? (
				<span
					aria-hidden="true"
					className={cn(
						"items-center pl-4 pr-2 text-muted-foreground shrink-0",
						isHero ? "hidden sm:inline-flex" : "inline-flex",
					)}
				>
					<Search className="w-4.5 h-4.5" strokeWidth={2} />
				</span>
			) : (
				<Button
					type="submit"
					variant="ghost"
					size="icon"
					aria-label={m.common_search()}
					className="w-auto h-full rounded-none pl-4 pr-2 py-0 text-muted-foreground hover:text-primary hover:bg-transparent dark:hover:bg-transparent shrink-0"
				>
					<Search className="w-4.5 h-4.5" strokeWidth={2} aria-hidden="true" />
				</Button>
			)}

			<Input
				ref={inputRef}
				type="search"
				name="q"
				maxLength={SEARCH_TEXT_MAX}
				enterKeyHint="search"
				placeholder={resolvedPlaceholder}
				value={searchQuery}
				onChange={handleInputChange}
				aria-label={resolvedAriaLabel}
				aria-describedby={ariaDescribedBy}
				className={cn(
					"flex-1 min-w-0 h-full rounded-none border-0 bg-transparent dark:bg-transparent py-0 shadow-none focus-visible:ring-0 focus-visible:border-transparent text-base pointer-fine:md:text-[15px] text-foreground placeholder:text-muted-foreground/80 [&::-webkit-search-cancel-button]:hidden",
					isHero && showSubmitButton ? "pl-4 sm:pl-0" : "pl-0",
					showSubmitButton ? "pr-2" : "pr-3",
				)}
			/>

			{searchQuery.length > 0 && (
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					onClick={handleClear}
					aria-label={m.common_clear_search()}
					className="size-7 mr-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-background shrink-0"
				>
					<X className="w-4 h-4" aria-hidden="true" />
				</Button>
			)}

			{showSubmitButton && (
				<Button
					type="submit"
					aria-label={m.common_search()}
					className={cn(
						"mr-1.5 rounded-full bg-primary text-primary-foreground text-xs font-bold tracking-wide hover:bg-primary/90 shrink-0",
						isHero
							? "relative inline-flex size-8 p-0 sm:w-auto sm:h-8 sm:px-4 pointer-coarse:after:content-[''] pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:-inset-x-1"
							: "inline-flex px-4 sm:px-5 h-8 md:h-9",
					)}
				>
					{isHero ? (
						<>
							<Search
								className="size-4 sm:hidden"
								strokeWidth={2.25}
								aria-hidden="true"
							/>
							<span className="hidden sm:inline">{m.common_search()}</span>
						</>
					) : (
						m.common_search()
					)}
				</Button>
			)}
		</>
	);

	if (isHero) {
		return (
			<search
				className={cn(
					"flex items-center w-full rounded-full bg-card border border-border/80 shadow-hero h-11 md:h-12 overflow-hidden focus-within:ring-2 focus-within:ring-brand-forest-foreground/70 transition-shadow",
					className,
				)}
			>
				<form
					onSubmit={handleSearchSubmit}
					className="flex-1 min-w-0 flex items-center h-full"
				>
					{formFields}
				</form>

				{trailingSlot && (
					<>
						<Separator
							orientation="vertical"
							className="data-[orientation=vertical]:h-5.5 bg-border shrink-0"
						/>
						{trailingSlot}
					</>
				)}
			</search>
		);
	}

	return (
		<search className={cn("w-full", className)}>
			<form
				onSubmit={handleSearchSubmit}
				className="flex items-center w-full rounded-full bg-card border border-border shadow-card h-11 md:h-12 overflow-hidden focus-within:ring-2 focus-within:ring-ring/35 focus-within:border-ring transition-all"
			>
				{formFields}
			</form>
		</search>
	);
}
