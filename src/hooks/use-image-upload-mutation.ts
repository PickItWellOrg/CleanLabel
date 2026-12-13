import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import imageCompression from "browser-image-compression";
import { getProductUploadUrls } from "#/server/upload-functions";

const PRE_RESIZE_THRESHOLD_BYTES = 1.5 * 1024 * 1024;

export function useImageUploadMutation() {
	const getUploadUrlsFn = useServerFn(getProductUploadUrls);

	return useMutation({
		mutationFn: async ({
			file,
			type,
		}: {
			file: File;
			type: "front" | "back";
		}) => {
			const options = {
				maxSizeMB: 0.8,
				maxWidthOrHeight: 2048,
				// Keep compression in-bundle; useWebWorker: true defaults to loading from cdn.jsdelivr.net
				useWebWorker: false,
				fileType: "image/jpeg",
			};
			const compressedBlob = await imageCompression(file, options);
			const compressedFile = new File([compressedBlob], file.name, {
				type: "image/jpeg",
			});

			const { uploadUrl, publicUrl, cacheControl } = await getUploadUrlsFn({
				data: {
					fileType: "image/jpeg",
					type,
					fileSize: compressedFile.size,
				},
			});

			const response = await fetch(uploadUrl, {
				method: "PUT",
				body: compressedFile,
				headers: {
					"Content-Type": "image/jpeg",
					...(cacheControl ? { "Cache-Control": cacheControl } : {}),
				},
			});

			if (!response.ok) throw new Error(`Failed to upload ${type} image`);
			return publicUrl;
		},
	});
}

export function useProductImageUploadMutation() {
	return useMutation({
		mutationFn: async ({
			file,
			side,
		}: {
			file: File;
			side: "front" | "back";
		}): Promise<{ url: string; thumbhash: string }> => {
			let uploadFile = file;

			if (file.size > PRE_RESIZE_THRESHOLD_BYTES) {
				try {
					const compressedBlob = await imageCompression(file, {
						maxSizeMB: 3,
						maxWidthOrHeight: 2400,
						useWebWorker: false,
					});
					if (compressedBlob.size > 0 && compressedBlob.size < file.size) {
						uploadFile = new File([compressedBlob], file.name, {
							type: compressedBlob.type || file.type,
						});
					}
				} catch {
					// Fall back to the original file if client-side pre-resize fails (e.g. HEIC)
					uploadFile = file;
				}
			}

			const formData = new FormData();
			formData.append("side", side);
			formData.append("file", uploadFile);

			const response = await fetch("/api/uploads/product-image", {
				method: "POST",
				body: formData,
			});

			if (!response.ok) {
				let message = `Failed to upload ${side} image`;
				try {
					const errorBody = (await response.json()) as { error?: string };
					if (errorBody.error) message = errorBody.error;
				} catch {
					// Ignore non-JSON error body
				}
				throw new Error(message);
			}

			const payload = (await response.json()) as {
				url?: string;
				thumbhash?: string;
			};
			if (!payload.url || !payload.thumbhash) {
				throw new Error("Invalid upload response from server");
			}

			return {
				url: payload.url,
				thumbhash: payload.thumbhash,
			};
		},
	});
}
