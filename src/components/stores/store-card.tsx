import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { StoreAvatar } from "#/components/stores/store-avatar";
import { Card } from "#/components/ui/card";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

type StoreCardProps = {
	store: {
		id: string;
		name: string;
		logoUrl?: string | null;
		productCount?: number | null;
	};
	className?: string;
};

export function StoreCard({ store, className }: StoreCardProps) {
	const count = store.productCount ?? 0;

	return (
		<Link
			to="/app/stores"
			search={{ storeId: store.id }}
			className={cn(
				"group block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
				className,
			)}
		>
			<Card
				asChild
				className="h-full rounded-2xl bg-card border-border py-0 p-4 sm:p-5 shadow-card hover:shadow-card-hover hover:border-brand-ochre/50 hover:-translate-y-0.5 transition-all duration-200 justify-between gap-4"
			>
				<article>
					<div className="flex items-start justify-between gap-2">
						<StoreAvatar name={store.name} logoUrl={store.logoUrl} size="lg" />
						<span className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center text-muted-foreground group-hover:bg-accent group-hover:text-accent-foreground group-hover:border-primary/20 transition-colors shrink-0">
							<ChevronRight
								className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
								aria-hidden="true"
							/>
						</span>
					</div>

					<div>
						<h3 className="text-[16px] sm:text-[17px] font-bold tracking-tight text-foreground group-hover:text-primary transition-colors leading-snug [text-wrap:balance]">
							{store.name}
						</h3>
						<p className="text-xs font-medium text-muted-foreground mt-1 tabular-nums">
							{count > 0
								? m.common_products_count({ count })
								: m.stores_card_browse_aisles()}
						</p>
					</div>
				</article>
			</Card>
		</Link>
	);
}
