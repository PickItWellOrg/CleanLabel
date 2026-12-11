import {
	type AnyFieldApi,
	revalidateLogic,
	type ValidationLogicFn,
} from "@tanstack/react-form";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

const baseRevalidateLogic = revalidateLogic({
	mode: "blur",
	modeAfterSubmission: "change",
});

/**
 * Validates fields on blur (after interaction) and submit, while also
 * re-validating on change whenever a field already has an error so feedback
 * clears as soon as the user fixes the value.
 */
export const authValidationLogic: ValidationLogicFn = (props) => {
	if (props.event.type === "change" && props.event.fieldName) {
		const meta = props.form.getFieldMeta(props.event.fieldName);
		if (meta?.errors && meta.errors.length > 0 && props.validators?.onDynamic) {
			return props.runValidation({
				validators: [{ fn: props.validators.onDynamic, cause: "dynamic" }],
				form: props.form,
			});
		}
	}

	return baseRevalidateLogic(props);
};

export function focusFirstInvalidField(formElement: HTMLFormElement | null) {
	if (!formElement) return;
	requestAnimationFrame(() => {
		const firstInvalid = formElement.querySelector<HTMLElement>(
			'[aria-invalid="true"]',
		);
		firstInvalid?.focus();
	});
}

export function useAuthErrorAnnouncer() {
	const [announcement, setAnnouncement] = useState("");
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, []);

	const announceError = (label: string, error: string) => {
		if (timerRef.current) clearTimeout(timerRef.current);
		setAnnouncement("");
		timerRef.current = setTimeout(() => {
			setAnnouncement(`${label}: ${error}`);
		}, 450);
	};

	const clearAnnouncement = () => {
		if (timerRef.current) clearTimeout(timerRef.current);
		setAnnouncement("");
	};

	const liveRegion = (
		<div aria-live="polite" className="sr-only">
			{announcement}
		</div>
	);

	return { announceError, clearAnnouncement, liveRegion };
}

function getFieldError(field: AnyFieldApi): string | undefined {
	if (!field.state.meta.errors.length) return undefined;
	return field.state.meta.errors.map(String).join(", ");
}

function getLatestFieldError(field: AnyFieldApi): string | undefined {
	const errors = field.form.getFieldMeta(field.name)?.errors;
	if (!errors?.length) return undefined;
	return errors.map(String).join(", ");
}

export function sanitizeRedirectPath(redirect?: string): string {
	if (
		typeof redirect === "string" &&
		redirect.startsWith("/") &&
		!redirect.startsWith("//") &&
		!redirect.startsWith("/\\")
	) {
		const pathname = redirect.split(/[?#]/)[0];
		if (pathname === "/login" || pathname === "/signup") {
			return "/app";
		}
		return redirect;
	}
	return "/app";
}

export function validateEmail(value: string) {
	if (!value.trim()) return m.auth_email_required();
	if (!/^\S+@\S+\.\S+$/.test(value)) return m.auth_email_invalid();
	return undefined;
}

export function validatePassword(value: string) {
	if (!value) return m.auth_password_required();
	if (value.length < 6) return m.auth_password_min_6();
	return undefined;
}

export function AuthSubmitButton({
	isSubmitting,
	idleLabel,
	submittingLabel,
}: {
	isSubmitting: boolean;
	idleLabel: string;
	submittingLabel: string;
}) {
	return (
		<Button
			type="submit"
			disabled={isSubmitting}
			className="w-full h-auto min-h-12 mt-1 px-5 py-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-sm sm:text-[15px] shadow-sm focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
		>
			{isSubmitting ? submittingLabel : idleLabel}
		</Button>
	);
}

const INPUT_BASE_CLASS =
	"w-full h-auto min-h-12 px-3.5 py-2 rounded-xl bg-background border shadow-none text-base sm:text-sm text-foreground placeholder:text-muted-foreground/80 transition-colors outline-none focus-visible:ring-2";

const INPUT_VALID_CLASS =
	"border-border hover:border-brand-ochre/50 focus-visible:border-ring focus-visible:ring-ring/25";

const INPUT_ERROR_CLASS =
	"border-destructive bg-danger/40 focus-visible:border-destructive focus-visible:ring-destructive/25";

type AuthFieldBaseProps = {
	field: AnyFieldApi;
	id: string;
	label: string;
	labelRight?: ReactNode;
	placeholder?: string;
	autoComplete?: string;
	enterKeyHint?: "next" | "done";
	required?: boolean;
	onBlurError?: (label: string, error: string) => void;
	onErrorCleared?: () => void;
};

type AuthEmailFieldProps = AuthFieldBaseProps;

export function AuthEmailField({
	field,
	id,
	label,
	labelRight,
	placeholder = m.auth_email_placeholder(),
	autoComplete = "username",
	enterKeyHint = "next",
	required = true,
	onBlurError,
	onErrorCleared,
}: AuthEmailFieldProps) {
	const error = getFieldError(field);
	const hasError = Boolean(error);
	const errorId = `${id}-error`;

	return (
		<div>
			<div className="flex items-center justify-between gap-2 mb-1.5">
				<Label
					htmlFor={id}
					className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
				>
					{label}
				</Label>
				{labelRight}
			</div>

			<Input
				id={id}
				name={field.name}
				type="email"
				required={required}
				autoComplete={autoComplete}
				autoCorrect="off"
				autoCapitalize="none"
				spellCheck={false}
				enterKeyHint={enterKeyHint}
				placeholder={placeholder}
				value={field.state.value}
				aria-invalid={hasError ? "true" : "false"}
				aria-describedby={hasError ? errorId : undefined}
				onBlur={() => {
					field.handleBlur();
					const latestError = getLatestFieldError(field);
					if (latestError) {
						onBlurError?.(label, latestError);
					}
				}}
				onChange={(e) => {
					field.handleChange(e.target.value);
					if (hasError) onErrorCleared?.();
				}}
				className={cn(
					INPUT_BASE_CLASS,
					hasError ? INPUT_ERROR_CLASS : INPUT_VALID_CLASS,
				)}
			/>

			<div className="min-h-5 mt-1.5">
				{hasError && (
					<p
						id={errorId}
						className="flex items-center gap-1.5 text-xs font-medium text-danger-foreground"
					>
						<AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
						<span>{error}</span>
					</p>
				)}
			</div>
		</div>
	);
}

type AuthPasswordFieldProps = AuthFieldBaseProps & {
	minLength?: number;
};

export function AuthPasswordField({
	field,
	id,
	label,
	labelRight,
	placeholder = "••••••••",
	autoComplete = "current-password",
	enterKeyHint = "done",
	required = true,
	minLength,
	onBlurError,
	onErrorCleared,
}: AuthPasswordFieldProps) {
	const [showPassword, setShowPassword] = useState(false);
	const error = getFieldError(field);
	const hasError = Boolean(error);
	const errorId = `${id}-error`;
	const warningId = `${id}-toggle-warning`;

	return (
		<div>
			<div className="flex items-center justify-between gap-2 mb-1.5">
				<Label
					htmlFor={id}
					className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
				>
					{label}
				</Label>
				{labelRight}
			</div>

			<div className="relative">
				<Input
					id={id}
					name={field.name}
					type={showPassword ? "text" : "password"}
					required={required}
					minLength={minLength}
					autoComplete={autoComplete}
					enterKeyHint={enterKeyHint}
					placeholder={placeholder}
					value={field.state.value}
					aria-invalid={hasError ? "true" : "false"}
					aria-describedby={hasError ? errorId : undefined}
					onBlur={() => {
						field.handleBlur();
						const latestError = getLatestFieldError(field);
						if (latestError) {
							onBlurError?.(label, latestError);
						}
					}}
					onChange={(e) => {
						field.handleChange(e.target.value);
						if (hasError) onErrorCleared?.();
					}}
					className={cn(
						INPUT_BASE_CLASS,
						"pr-12",
						hasError ? INPUT_ERROR_CLASS : INPUT_VALID_CLASS,
					)}
				/>

				<Button
					type="button"
					variant="ghost"
					size="icon"
					onClick={() => setShowPassword((prev) => !prev)}
					aria-pressed={showPassword}
					aria-label={
						showPassword
							? m.auth_hide_field({ field: label.toLowerCase() })
							: m.auth_show_field({ field: label.toLowerCase() })
					}
					aria-describedby={warningId}
					className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg text-muted-foreground hover:text-primary hover:bg-border/50 focus-visible:ring-2 focus-visible:ring-ring"
				>
					{showPassword ? (
						<EyeOff className="w-4 h-4" aria-hidden="true" />
					) : (
						<Eye className="w-4 h-4" aria-hidden="true" />
					)}
				</Button>
				<span id={warningId} className="sr-only">
					{m.auth_password_visibility_warning()}
				</span>
			</div>

			<div className="min-h-5 mt-1.5">
				{hasError && (
					<p
						id={errorId}
						className="flex items-center gap-1.5 text-xs font-medium text-danger-foreground"
					>
						<AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
						<span>{error}</span>
					</p>
				)}
			</div>
		</div>
	);
}
