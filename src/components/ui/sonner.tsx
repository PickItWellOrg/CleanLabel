import {
	CircleCheckIcon,
	InfoIcon,
	Loader2Icon,
	OctagonXIcon,
	TriangleAlertIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useIsMobile } from "#/hooks/use-mobile";

const Toaster = ({ position, mobileOffset, ...props }: ToasterProps) => {
	// Dark mode is not yet wired to a theme provider; keep locked to light (see ADR 0006).
	const isMobile = useIsMobile();

	return (
		<Sonner
			theme="light"
			position={position ?? (isMobile ? "top-center" : "bottom-right")}
			mobileOffset={
				mobileOffset ?? {
					top: "calc(1rem + env(safe-area-inset-top, 0px))",
				}
			}
			className="toaster group"
			icons={{
				success: <CircleCheckIcon className="size-4" />,
				info: <InfoIcon className="size-4" />,
				warning: <TriangleAlertIcon className="size-4" />,
				error: <OctagonXIcon className="size-4" />,
				loading: <Loader2Icon className="size-4 animate-spin" />,
			}}
			style={
				{
					"--normal-bg": "var(--popover)",
					"--normal-text": "var(--popover-foreground)",
					"--normal-border": "var(--border)",
					"--border-radius": "var(--radius)",
				} as React.CSSProperties
			}
			{...props}
		/>
	);
};

export { Toaster };
