import { useEffect, useRef } from "react";

// Coordinates are in the jar SVG's viewBox. A half-turn travels π radii
// around the paper, but only the near half of the cylinder is visible.
const radius = 140;
const center = 300;
const curvature = 10;

type Ink = { node: SVGGraphicsElement; angle: number };

function project({ node, angle }: Ink, turn: number) {
	const theta = angle - turn;
	const depth = Math.cos(theta);
	const hidden = node.getAttribute("visibility") === "hidden";
	if (depth <= 0.02) {
		if (!hidden) node.setAttribute("visibility", "hidden");
		return;
	}
	if (hidden) node.removeAttribute("visibility");
	const side = Math.sin(theta);
	const x = center + radius * side;
	const y = curvature * (depth - 1);
	// The horizontal tangent compresses and tilts each glyph towards the rim.
	node.setAttribute(
		"transform",
		`matrix(${depth} ${(-curvature * side) / radius} 0 1 ${x} ${y})`,
	);
}

// Keep a single localized SVG line for SSR and measurement. Repaint its
// letters as vectors at their projected positions instead of stretching
// a cached bitmap of the whole line on every scroll frame.
function measureInk(paper: SVGGElement, letters: SVGGElement) {
	const ink: Ink[] = [];
	for (const piece of paper.querySelectorAll<SVGGElement>("[data-arc]")) {
		ink.push({ node: piece, angle: Number(piece.dataset.arc) / radius });
	}
	const fragment = document.createDocumentFragment();
	for (const line of paper.querySelectorAll<SVGTextElement>("text")) {
		const value = line.textContent ?? "";
		const face = line.hasAttribute("data-back") ? Math.PI : 0;
		for (let i = 0; i < value.length; i++) {
			if (value[i] === " ") continue;
			const start = line.getStartPositionOfChar(i).x;
			const end = line.getEndPositionOfChar(i).x;
			const letter = line.cloneNode(false) as SVGTextElement;
			letter.removeAttribute("visibility");
			letter.setAttribute("x", "0");
			letter.textContent = value[i];
			fragment.append(letter);
			ink.push({
				node: letter,
				angle: face + ((start + end) / 2 - center) / radius,
			});
		}
	}
	letters.replaceChildren(fragment);
	return ink;
}

export function useJarRotation() {
	const vesselRef = useRef<SVGGElement>(null);
	useEffect(() => {
		const vessel = vesselRef.current;
		const paper = vessel?.querySelector<SVGGElement>("[data-paper]");
		const letters = vessel?.querySelector<SVGGElement>("[data-letters]");
		const beans = vessel?.querySelector<SVGGElement>(".jar-beans");
		const svg = vessel?.ownerSVGElement;
		if (!vessel || !paper || !letters || !svg) return;
		const style = getComputedStyle(vessel);
		let ink: Ink[] = [];
		let previous = -1;
		let frame = 0;
		const paint = () => {
			frame = 0;
			const progress = Number(style.getPropertyValue("--jar-turn")) || 0;
			if (progress === previous) return;
			previous = progress;
			const turn = progress * Math.PI;
			vessel.setAttribute("transform", `rotate(${8 * (1 - progress)} 300 270)`);
			beans?.setAttribute("transform", `translate(${112 - 224 * progress} 0)`);
			for (const piece of ink) project(piece, turn);
		};
		function queuePaint() {
			if (!frame) frame = requestAnimationFrame(paint);
		}
		const measure = () => {
			ink = measureInk(paper, letters);
			previous = -1;
			cancelAnimationFrame(frame);
			paint();
			vessel.setAttribute("data-projected", "");
		};
		measure();
		const resize = new ResizeObserver(queuePaint);
		resize.observe(svg);
		const viewport = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) {
					window.addEventListener("scroll", queuePaint, { passive: true });
					queuePaint();
				} else {
					window.removeEventListener("scroll", queuePaint);
				}
			},
			{ rootMargin: "150px" },
		);
		viewport.observe(svg);
		document.fonts.addEventListener("loadingdone", measure);
		window.addEventListener("resize", queuePaint);
		const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
		motion.addEventListener("change", queuePaint);
		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			viewport.disconnect();
			window.removeEventListener("scroll", queuePaint);
			window.removeEventListener("resize", queuePaint);
			motion.removeEventListener("change", queuePaint);
			document.fonts.removeEventListener("loadingdone", measure);
			letters.replaceChildren();
			vessel.removeAttribute("data-projected");
		};
	}, []);
	return vesselRef;
}
