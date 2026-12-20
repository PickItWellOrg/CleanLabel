export const PROFILE_NAME_MAX = 100;
const PROFILE_DISPLAY_NAME_MAX = 200;
const PROFILE_IMAGE_MAX = 2048;

function clampString(value: unknown, maxLength: number): unknown {
	if (typeof value === "string" && value.length > maxLength) {
		return value.slice(0, maxLength);
	}
	return value;
}

export function clampProfileFields(
	data: Record<string, unknown>,
): Record<string, unknown> {
	const result: Record<string, unknown> = {};

	if (Object.hasOwn(data, "firstName")) {
		result.firstName = clampString(data.firstName, PROFILE_NAME_MAX);
	}
	if (Object.hasOwn(data, "lastName")) {
		result.lastName = clampString(data.lastName, PROFILE_NAME_MAX);
	}
	if (Object.hasOwn(data, "name")) {
		result.name = clampString(data.name, PROFILE_DISPLAY_NAME_MAX);
	}
	if (Object.hasOwn(data, "image")) {
		const image = data.image;
		result.image =
			typeof image === "string" && image.length > PROFILE_IMAGE_MAX
				? null
				: image;
	}

	return result;
}

export const profileFieldHooks = {
	create: {
		before: async (user: Record<string, unknown>) => ({
			data: clampProfileFields(user),
		}),
	},
	update: {
		before: async (user: Record<string, unknown>) => ({
			data: clampProfileFields(user),
		}),
	},
};
