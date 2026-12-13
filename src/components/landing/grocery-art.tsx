function Bottle() {
	return (
		<g>
			<path d="M16 8V28C16 39 5 38 5 54V111Q5 116 10 116H38Q43 116 43 111V54C43 38 32 39 32 28V8Z" />
			<rect x="14" y="2" width="20" height="7" rx="2" />
			<path d="M6 57H42M6 100H42M10 52L15 43M11 105V109M17 25H31" />
			<path
				d="M24 91V72M24 83Q11 81 13 71Q25 72 24 83ZM24 77Q35 76 35 65Q23 65 24 77Z"
				stroke="var(--brand-gold)"
			/>
		</g>
	);
}
function Tin() {
	return (
		<g>
			<path d="M2 5V64C2 71 50 71 50 64V5Z" />
			<ellipse cx="26" cy="5" rx="24" ry="4" />
			<path d="M3 13Q26 20 49 13M3 56Q26 62 49 56" />
			<g stroke="var(--brand-gold)">
				<path d="M27 29Q16 24 13 34C9 55 42 54 39 34Q37 26 27 29ZM26 32L19 27M26 32L27 23M26 32L33 27M19 36L18 39" />
			</g>
		</g>
	);
}
function Carton() {
	return (
		<g>
			<path d="M2 105V28L14 10V3H53V10L64 28V105ZM2 28H64M14 10H53L43 28V105M43 28L53 20L64 28M53 20V10M50 46H57M50 52H57M50 58H57" />
			<path
				d="M3 89H42M3 41H42M22 51Q1 77 22 78Q42 77 22 51ZM17 68Q17 72 21 73"
				stroke="var(--brand-gold)"
			/>
		</g>
	);
}

export function CartMark() {
	return (
		<g strokeWidth="14" strokeLinecap="round" strokeLinejoin="round">
			<path
				d="M161 151H145Q136 151 133 164M132 166a13 13 0 1 0 .1 0M247 166a13 13 0 1 0 .1 0"
				stroke="var(--brand-gold)"
				strokeWidth="10"
			/>
			<path d="M92 74H131Q136 74 138 79L161 146Q163 152 169 152H236Q242 152 245 146L264 100M162 88H209" />
			<path
				className="cart-tick"
				pathLength="1"
				d="M183 109L202 127L256 66"
				stroke="var(--brand-gold)"
				strokeWidth="23"
			/>
			<path
				className="cart-rays"
				stroke="var(--brand-gold)"
				strokeWidth="11"
				d="M273 19L264 44M286 57L312 43M286 82L312 92"
			/>
		</g>
	);
}

export function ClosingArtwork() {
	return (
		<>
			<svg
				aria-hidden="true"
				viewBox="75 6 250 200"
				className="closing-cart w-24 mx-auto"
				stroke="currentColor"
				fill="none"
			>
				<CartMark />
			</svg>
			<svg
				aria-hidden="true"
				viewBox="0 0 210 235"
				fill="var(--brand-forest)"
				stroke="currentColor"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.7"
				className="absolute left-[3%] bottom-[10%] w-[20%] max-w-72 hidden lg:block -rotate-12"
			>
				<g transform="translate(35 15) scale(1.65)">
					<Bottle />
				</g>
				<g transform="translate(94 87) scale(1.55)">
					<Tin />
				</g>
				<path
					d="M129 60L152 35M142 72L171 61M115 49L122 27M14 216H187"
					stroke="var(--brand-gold)"
					strokeWidth="3"
				/>
			</svg>
			<svg
				aria-hidden="true"
				viewBox="0 0 210 235"
				fill="var(--brand-forest)"
				stroke="currentColor"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.7"
				className="absolute right-[3%] bottom-[10%] w-[20%] max-w-72 hidden lg:block rotate-12"
			>
				<g transform="translate(62 23) scale(1.6)">
					<Carton />
				</g>
				<g transform="translate(17 104) scale(1.4)">
					<Tin />
				</g>
				<path
					d="M28 52L48 74M30 90L9 81M52 50L49 32M14 216H187"
					stroke="var(--brand-gold)"
					strokeWidth="3"
				/>
			</svg>
		</>
	);
}
