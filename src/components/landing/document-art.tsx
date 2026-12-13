import type { LegalRoutePath } from "#/components/landing/landing-data";

const gold = "var(--brand-gold)";
const forest = "var(--brand-forest)";

const illustrations = {
	"/metodologie": (
		<g transform="rotate(-9 96 92)">
			<rect x="44" y="34" width="93" height="118" rx="8" />
			<path
				d="M56 49H125M56 58H125M56 73H91M56 85H76M56 97H72M56 109H76M56 135H90"
				stroke={gold}
			/>
			<circle cx="113" cy="99" r="32" fill={forest} strokeWidth="5" />
			<path d="M136 123L163 153" strokeWidth="12" />
			<path d="M136 123L163 153" stroke={gold} strokeWidth="6" />
			<path d="M98 89H128M94 99H125M99 109H115" stroke={gold} strokeWidth="4" />
		</g>
	),
	"/disclaimer": (
		<g transform="rotate(13 100 90)">
			<path d="M45 45V111L110 161L169 91L103 35H55Q45 35 45 45Z" />
			<circle cx="64" cy="53" r="6" stroke={gold} />
			<path d="M64 53C15 36 29 4 54 15Q78 25 68 35" stroke={gold} />
			<circle cx="110" cy="97" r="30" />
			<path
				d="M110 94V112M103 112H117M104 94H110"
				stroke={gold}
				strokeWidth="5"
			/>
			<circle cx="110" cy="82" r="3" fill={gold} stroke="none" />
		</g>
	),
	"/confidentialitate": (
		<g>
			<path d="M100 23Q77 44 43 47V84Q43 133 100 158Q157 133 157 84V47Q123 44 100 23Z" />
			<path
				d="M100 36Q77 53 53 55V84Q53 125 100 146Q147 125 147 84V55Q123 53 100 36Z"
				strokeWidth="1.5"
				stroke={gold}
			/>
			<path d="M75 91L93 109L131 66" strokeWidth="12" stroke={gold} />
		</g>
	),
	"/termeni": (
		<g transform="rotate(9 100 90)">
			<path d="M61 27L70 35L79 27L88 35L97 27L106 35L115 27L124 35L133 27L142 35V132Q142 151 124 151H51Q61 148 61 133Z" />
			<path d="M51 151Q36 151 36 127H108Q108 149 124 151" fill={forest} />
			<path
				d="M77 52H126M77 63H126M77 83H99M118 83H126M77 94H99M118 94H126M77 105H99M118 105H126"
				stroke={gold}
			/>
		</g>
	),
	"/cookies": (
		<g>
			<path d="M112 32C53 16 12 95 59 136S181 141 159 84Q140 89 136 70Q108 65 112 32Z" />
			<path d="M100 43Q60 43 54 83M66 125Q98 152 134 121" strokeWidth="1.7" />
			<g stroke={gold} fill={gold}>
				<circle cx="83" cy="74" r="6" />
				<circle cx="71" cy="106" r="4" />
				<circle cx="111" cy="117" r="7" />
				<circle cx="128" cy="93" r="4" />
				<circle cx="102" cy="91" r="2" />
				<circle cx="133" cy="47" r="4" />
				<circle cx="149" cy="29" r="2" />
				<circle cx="160" cy="59" r="5" />
			</g>
		</g>
	),
} satisfies Record<LegalRoutePath, React.ReactNode>;

export function DocumentArt({ path }: { path: LegalRoutePath }) {
	return (
		<svg
			viewBox="0 0 200 180"
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth="3"
			className="w-20 sm:w-36 lg:w-56 shrink-0"
		>
			<circle
				cx="100"
				cy="90"
				r="85"
				stroke={gold}
				strokeDasharray="1 7"
				strokeWidth="1.5"
				opacity=".6"
			/>
			<path
				d="M20 111L8 116M27 126L18 137M35 137L33 149M170 58L183 44M178 68L195 64"
				stroke={gold}
				strokeWidth="4"
			/>
			{illustrations[path]}
		</svg>
	);
}
