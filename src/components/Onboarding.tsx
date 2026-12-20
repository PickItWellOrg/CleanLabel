import { AlertCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { getLocalizedAuthError } from "#/lib/i18n";
import { PROFILE_NAME_MAX } from "#/lib/profile-fields";
import { m } from "#/paraglide/messages.js";

export function Onboarding({ user }: { user: any }) {
	const [isOpen, setIsOpen] = useState(false);
	const [firstName, setFirstName] = useState(user.firstName || "");
	const [lastName, setLastName] = useState(user.lastName || "");
	const [isSubmitting, setIsSubmitting] = useState(false);

	// Check if this is their first login (e.g. account created in the last 5 minutes)
	useEffect(() => {
		if (user && !user.hasCompletedOnboarding) {
			const createdAt = new Date(user.createdAt).getTime();
			const now = Date.now();
			const isRecent = now - createdAt < 1000 * 60 * 5;
			const hasDismissed = sessionStorage.getItem(
				`onboarding_dismissed_${user.id}`,
			);

			if (isRecent && !hasDismissed) {
				setIsOpen(true);
			}
		}
	}, [user]);

	if (user?.hasCompletedOnboarding) return null;

	const handleSave = async () => {
		if (!firstName || !lastName) {
			toast.error(m.onboarding_validation_names());
			return;
		}

		setIsSubmitting(true);
		const { error } = await authClient.updateUser({
			name: `${firstName} ${lastName}`,
			firstName,
			lastName,
			hasCompletedOnboarding: true,
		});

		setIsSubmitting(false);

		if (error) {
			toast.error(getLocalizedAuthError(error, m.onboarding_update_failed()));
		} else {
			toast.success(m.onboarding_update_success());
			setIsOpen(false);
			// Force refresh session to remove banner/dialog
			window.location.reload();
		}
	};

	const handleDismiss = () => {
		setIsOpen(false);
		sessionStorage.setItem(`onboarding_dismissed_${user.id}`, "true");
	};

	return (
		<>
			{/* Non-intrusive warning banner */}

			<div className="bg-brand-forest text-brand-forest-foreground px-4 py-2 flex items-center justify-between text-sm shadow-sm z-40 relative">
				<div className="flex items-center gap-2">
					<AlertCircle className="w-4 h-4" />
					<span>{m.onboarding_banner_text()}</span>
				</div>
				<Button
					variant="secondary"
					size="sm"
					onClick={() => setIsOpen(true)}
					className="h-7 text-xs bg-brand-gold text-brand-gold-foreground hover:bg-brand-gold/90"
				>
					{m.onboarding_banner_cta()}
				</Button>
			</div>

			<Dialog open={isOpen} onOpenChange={handleDismiss}>
				<DialogContent className="sm:max-w-md bg-card border border-border">
					<DialogHeader>
						<DialogTitle className="text-xl">
							{m.onboarding_dialog_title()}
						</DialogTitle>
						<DialogDescription className="text-muted-foreground">
							{m.onboarding_dialog_desc()}
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-4 py-4">
						<div className="space-y-2">
							<Label htmlFor="firstName">
								{m.onboarding_first_name_label()}
							</Label>
							<Input
								id="firstName"
								maxLength={PROFILE_NAME_MAX}
								placeholder={m.onboarding_first_name_placeholder()}
								value={firstName}
								onChange={(e) => setFirstName(e.target.value)}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="lastName">{m.onboarding_last_name_label()}</Label>
							<Input
								id="lastName"
								maxLength={PROFILE_NAME_MAX}
								placeholder={m.onboarding_last_name_placeholder()}
								value={lastName}
								onChange={(e) => setLastName(e.target.value)}
							/>
						</div>
					</div>
					<DialogFooter className="flex justify-end gap-2 sm:justify-end mt-4">
						<Button
							type="button"
							variant="ghost"
							onClick={handleDismiss}
							className="text-muted-foreground"
						>
							{m.onboarding_later()}
						</Button>
						<Button
							type="button"
							onClick={handleSave}
							disabled={isSubmitting}
							className="bg-primary hover:bg-primary/90 text-primary-foreground"
						>
							{isSubmitting ? m.onboarding_saving() : m.onboarding_save()}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
