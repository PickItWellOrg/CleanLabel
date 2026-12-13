import { useId } from "react";
import { CartMark } from "#/components/landing/grocery-art";
import { getHeroDemoData } from "#/components/landing/landing-data";
import { useJarRotation } from "#/components/landing/use-jar-rotation";
import { ScoreBadge } from "#/components/ui/score-badge";
import { m } from "#/paraglide/messages.js";

// Each row sits behind the next. Vary the height, size and angle without
// randomizing the SVG between server rendering and hydration.
const rows = [
	[158, 0.78, 0],
	[176, 0.94, 15],
	[199, 1, 0],
	[221, 0.93, 12],
	[389, 0.92, 0],
	[411, 1, 15],
	[435, 0.93, 0],
	[458, 1, 14],
] as const;

function Chickpeas({ seed }: { seed: string }) {
	return (
		<g className="jar-beans">
			{rows.map(([y, scale, offset]) => (
				<g key={y} opacity={y === 158 ? 0.76 : 1}>
					{Array.from({ length: 20 }, (_, i) => {
						const x = 26 + i * 28 + offset;
						const rotation = (i * 137 + y * 41) % 360;
						const size = scale + 0.11 * Math.cos(y + i * 3.7);
						const height = y + Math.sin(i * 2.4 + y) * 4;
						return (
							<use
								key={x}
								href={seed}
								transform={`translate(${x} ${height.toFixed(2)}) rotate(${rotation}) scale(${size.toFixed(2)})`}
							/>
						);
					})}
				</g>
			))}
		</g>
	);
}

export function LabelIllustration() {
	const { featuredProduct: product } = getHeroDemoData();
	const id = useId();
	const vesselRef = useJarRotation();
	const paint = (name: string) => `url(#${id}-${name})`;
	return (
		<figure className="label-art relative mx-auto w-full">
			<figcaption className="sr-only">
				<ScoreBadge score={product.score} />
				{product.brand} {product.name}. {product.ingredients}{" "}
				{product.additivesLabel}. {m.product_stores_spotted_subtitle()}{" "}
				{product.stores.join(", ")}.
			</figcaption>
			<svg
				aria-hidden="true"
				viewBox="0 0 600 540"
				className="w-full overflow-visible"
				fill="none"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<defs>
					<linearGradient id={`${id}-lid`}>
						<stop stopColor="#985d20" />
						<stop offset=".09" stopColor="#efb34d" />
						<stop offset=".23" stopColor="#fff1b1" />
						<stop offset=".43" stopColor="#e9b55b" />
						<stop offset=".67" stopColor="#bb7a28" />
						<stop offset=".9" stopColor="#edbd64" />
						<stop offset="1" stopColor="#93571c" />
					</linearGradient>
					<linearGradient id={`${id}-paper`}>
						<stop stopColor="#c7995d" />
						<stop offset=".1" stopColor="#f4dba7" />
						<stop offset=".3" stopColor="#fff7df" />
						<stop offset=".63" stopColor="#ffedc5" />
						<stop offset=".94" stopColor="#e3bf83" />
						<stop offset="1" stopColor="#ba8641" />
					</linearGradient>
					<linearGradient id={`${id}-glass`}>
						<stop stopColor="#092d20" stopOpacity=".8" />
						<stop offset=".12" stopColor="#fff7cc" stopOpacity=".36" />
						<stop offset=".29" stopColor="#ffedb9" stopOpacity=".04" />
						<stop offset=".7" stopColor="#67340b" stopOpacity=".12" />
						<stop offset=".94" stopColor="#153823" stopOpacity=".64" />
						<stop offset="1" stopColor="#fff5c3" stopOpacity=".7" />
					</linearGradient>
					<radialGradient id={`${id}-pea`} cx=".32" cy=".22" r=".82">
						<stop stopColor="#ffebae" />
						<stop offset=".58" stopColor="#e1a446" />
						<stop offset="1" stopColor="#99591c" />
					</radialGradient>
					<g id={`${id}-seed`}>
						<path
							d="M-16 0Q-16-13-5-15Q4-17 10-10L17-9L15-1Q17 12 4 15Q-12 18-16 0Z"
							fill={paint("pea")}
							stroke="#76481d"
							strokeWidth="1.5"
						/>
						<path
							d="M9-9Q2-8 1-2Q1 2-4 3M5-5Q3 3-1 5"
							stroke="#975918"
							strokeWidth="1.25"
						/>
						<path d="M-11-3Q-10-10-4-10" stroke="#fff4cc" strokeWidth="2" />
					</g>
					<linearGradient id={`${id}-brine`} x2="0" y2="1">
						<stop stopColor="#edd48f" stopOpacity=".65" />
						<stop offset=".15" stopColor="#925319" />
						<stop offset="1" stopColor="#5a3013" />
					</linearGradient>
					<linearGradient id={`${id}-shine`}>
						<stop stopColor="#fff" stopOpacity=".7" />
						<stop offset="1" stopColor="#fffae8" stopOpacity="0" />
					</linearGradient>
					<pattern
						id={`${id}-rib`}
						width="6"
						height="36"
						patternUnits="userSpaceOnUse"
					>
						<path d="M1 0V36" stroke="#864918" strokeWidth="2" />
						<path d="M3 0V36" stroke="#fff5bf" />
					</pattern>
					<path
						id={`${id}-body`}
						d="M201 91H399V117C399 143 440 134 440 188V431Q440 463 408 469Q300 484 192 469Q160 463 160 431V188C160 134 201 143 201 117Z"
					/>
					<clipPath id={`${id}-inside`}>
						<use
							href={`#${id}-body`}
							transform="translate(22 26) scale(.927 .914)"
						/>
					</clipPath>
					<clipPath id={`${id}-band`}>
						<path d="M160 199Q300 221 440 199V385Q300 411 160 385Z" />
					</clipPath>
					<g id={`${id}-sprig`} stroke="currentColor" strokeWidth="2">
						<path d="M0 0Q-35-86 2-183M-12-43Q-67-61-65-110Q-23-97-12-43ZM-14-79Q34-92 35-147Q-8-124-14-79ZM-12-118Q-57-144-45-185Q-5-161-12-118ZM-1-176Q-8-219 29-245Q42-202-1-176Z" />
						<path
							d="M-12-43L-53-94M-14-79L24-127M-12-118L-39-166M-1-176L20-224"
							strokeWidth="1.2"
						/>
					</g>
					<path
						id={`${id}-star`}
						d="M0-18Q2-2 14 0Q2 2 0 18Q-2 2-14 0Q-2-2 0-18"
						fill="currentColor"
					/>
				</defs>
				<g className="text-brand-gold" stroke="currentColor">
					<circle cx="302" cy="271" r="217" opacity=".27" />
					<circle
						cx="302"
						cy="271"
						r="229"
						strokeDasharray="1 9"
						opacity=".64"
						strokeWidth="2"
					/>
					<path
						d="M69 463Q286 460 533 463M99 475H163M415 477H503M182 490H384"
						opacity=".55"
						strokeWidth="2"
					/>
					<ellipse
						cx="288"
						cy="466"
						rx="173"
						ry="17"
						stroke="none"
						fill="#092b20"
						opacity=".65"
					/>
					<g className="jar-foliage">
						<use
							href={`#${id}-sprig`}
							transform="translate(175 453) rotate(-29) scale(.91)"
						/>
						<use
							href={`#${id}-sprig`}
							transform="translate(406 459) rotate(34) scale(-1.04 1.04)"
						/>
						<use
							href={`#${id}-sprig`}
							transform="translate(407 451) rotate(66) scale(.63)"
						/>
						<path
							d="M473 97l33-28M483 123l48-10M449 78l10-25"
							strokeWidth="7"
						/>
						<use
							href={`#${id}-star`}
							transform="translate(108 154) scale(1.3)"
						/>
						<use
							href={`#${id}-star`}
							transform="translate(148 108) scale(.55)"
						/>
						<use
							href={`#${id}-star`}
							transform="translate(522 198) scale(.75)"
						/>
					</g>
				</g>
				<g ref={vesselRef} className="jar-vessel" transform="rotate(8 300 270)">
					<use
						href={`#${id}-body`}
						fill="#315744"
						stroke="#ffeab9"
						strokeWidth="3.5"
					/>
					<g clipPath={paint("inside")}>
						<path
							d="M152 151 Q300 124 448 151 V475H152Z"
							fill={paint("brine")}
						/>
						<ellipse
							cx="300"
							cy="147"
							rx="114"
							ry="10"
							fill="#ffdf91"
							opacity=".37"
						/>
						<Chickpeas seed={`#${id}-seed`} />
						<path
							d="M180 144Q293 164 420 144"
							stroke="#fff1bc"
							strokeWidth="2"
							opacity=".72"
						/>
						<path
							d="M172 151Q275 178 421 155"
							stroke="#ffe3a2"
							strokeWidth="1.5"
							opacity=".4"
						/>
						<g
							fill="#fff5c3"
							fillOpacity=".42"
							stroke="#ffedc5"
							strokeWidth=".7"
						>
							<circle cx="238" cy="144" r="2" />
							<circle cx="245" cy="142" r="1" />
							<circle cx="386" cy="154" r="2.4" />
							<circle cx="393" cy="159" r="1.5" />
						</g>
					</g>
					<use href={`#${id}-body`} fill={paint("glass")} />
					<path
						fill={paint("shine")}
						opacity=".6"
						d="M204 148 Q194 177 194 198L223 201 Q223 159 240 143ZM190 404L191 436Q192 453 214 455L217 406Z"
					/>
					<path
						d="M188 460Q295 478 413 460"
						stroke="#fff4d8"
						strokeWidth="5"
						opacity=".45"
					/>
					<g stroke="#ffefc5" strokeWidth="2">
						<path d="M195 111Q300 122 405 111M195 121Q300 132 405 121M192 130Q300 143 408 130" />
						<path
							d="M173 191Q173 155 204 146M171 405V434Q171 452 188 454M425 409V433"
							strokeWidth="6"
						/>
						<path
							d="M185 193Q185 165 205 156M184 407V432M420 166Q430 176 429 192M223 466Q300 474 377 466"
							strokeWidth="2.5"
						/>
					</g>
					<g clipPath={paint("band")}>
						<path fill={paint("paper")} d="M154 190H446V410H154Z" />
						<path
							d="M156 207Q300 230 444 207M156 377Q300 404 444 377"
							stroke="#9c702e"
							strokeWidth="2"
						/>
						<path
							d="M156 212Q300 235 444 212M156 372Q300 399 444 372"
							stroke="#9c702e"
						/>
						<g
							textAnchor="middle"
							fill="var(--brand-forest)"
							textRendering="geometricPrecision"
						>
							<g data-paper="">
								<text
									x="300"
									y="266"
									fontSize="24"
									className="font-display font-bold"
								>
									{product.brand}
								</text>
								<text
									x="300"
									y="328"
									fontSize={product.name.length > 6 ? 38 : 64}
									className="font-display font-bold"
									letterSpacing="-1.5"
								>
									{product.name}
								</text>
								<text
									data-back=""
									visibility="hidden"
									x="300"
									y="258"
									fontSize="16"
									fontWeight="700"
								>
									{m.product_declared_ingredients_title()}
								</text>
								<text
									data-back=""
									visibility="hidden"
									x="300"
									y="297"
									className="font-display"
									fontSize="21"
									fontWeight="600"
								>
									{product.ingredients}
								</text>
								<text
									data-back=""
									visibility="hidden"
									x="300"
									y="335"
									fontSize="18"
									fontWeight="800"
								>
									{product.additivesLabel}
								</text>
								<g fill="none" stroke="#ad7729" strokeWidth="2">
									{[-1, 1].map((side) => (
										<g
											key={side}
											data-arc={side * 130}
											transform={`translate(${300 + side * 111} 0)`}
										>
											<use
												href={`#${id}-sprig`}
												color="#326142"
												stroke="none"
												transform={`translate(0 358) rotate(${side * 5}) scale(${side * -0.49} .49)`}
											/>
										</g>
									))}
									<g data-arc="0" transform="translate(300 0)">
										<path d="M-50 247Q0 210 50 247M-55 348Q-31 348-23 359Q0 384 23 359Q31 348 55 348" />
										<use
											href={`#${id}-seed`}
											transform="translate(-13 354) rotate(74) scale(.72)"
										/>
										<use
											href={`#${id}-seed`}
											transform="translate(10 354) rotate(-40) scale(.87)"
										/>
									</g>
									<g
										data-arc={Math.PI * 70}
										visibility="hidden"
										stroke="var(--brand-forest)"
									>
										<g transform="translate(-60 256) scale(.31)">
											<CartMark />
										</g>
									</g>
									{[-100, -75, -50, -25, 0, 25, 50, 75, 100].map((offset) => (
										<g
											key={offset}
											data-arc={Math.PI * 140 + offset}
											visibility="hidden"
										>
											<path
												d="M-12.5 270H12.5 M-12.5 311H12.5"
												strokeWidth="1.6"
											/>
										</g>
									))}
									<g data-arc={Math.PI * 140} visibility="hidden">
										<path
											d="M-46 357H46"
											stroke="var(--brand-forest)"
											strokeWidth="15"
											strokeLinecap="butt"
											strokeDasharray="2 2 1 4 3 2 1 2 5 1"
										/>
									</g>
								</g>
							</g>
							<g data-letters="" />
						</g>
						<path
							d="M156 193H444V407H156Z"
							opacity=".33"
							fill={paint("glass")}
						/>
					</g>
					<g stroke="#ffeab9" strokeWidth="2.5">
						<path
							d="M186 70Q186 60 196 59Q300 45 404 59Q414 60 414 70V100Q300 116 186 100Z"
							fill={paint("lid")}
						/>
						<path
							d="M187 68Q300 57 413 68V93Q300 105 187 93Z"
							fill={paint("rib")}
							opacity=".52"
							stroke="none"
						/>
						<path d="M188 94Q300 106 412 94M190 68Q300 57 410 68" />
						<path d="M189 98Q300 112 411 98" stroke="#884f14" strokeWidth="2" />
						<path
							d="M199 62Q284 53 375 59"
							stroke="#fff9cd"
							strokeWidth="3"
							opacity=".87"
						/>
						<path
							d="M224 67L250 65L237 96L211 94Z"
							fill={paint("shine")}
							stroke="none"
							opacity=".72"
						/>
					</g>
				</g>
				<use
					href={`#${id}-seed`}
					transform="translate(121 450) rotate(150) scale(1.26)"
				/>
				<use
					href={`#${id}-seed`}
					transform="translate(83 465) rotate(8) scale(.88)"
				/>
				<use
					href={`#${id}-seed`}
					transform="translate(454 470) rotate(267) scale(1.1)"
				/>
				<g className="jar-guides" stroke="var(--brand-gold)" strokeWidth="2">
					<path
						pathLength="1"
						d="M188 310H154L128 284H64M412 279H451L477 253H538"
					/>
					<circle cx="188" cy="310" r="4" fill="var(--brand-gold)" />
					<circle cx="412" cy="279" r="4" fill="var(--brand-gold)" />
				</g>
			</svg>
			<div
				aria-hidden="true"
				className="jar-discovery absolute top-0 inset-x-0 aspect-[10/9] pointer-events-none"
			>
				<ScoreBadge
					score={product.score}
					className="absolute left-[2%] top-[43%] w-[20%] h-auto"
				/>
				<div className="absolute right-0 top-[49%] w-[24%] text-center font-bold leading-relaxed">
					{product.stores.map((store) => (
						<div key={store}>{store}</div>
					))}
				</div>
			</div>
			<p
				aria-hidden="true"
				className="jar-static text-center font-medium text-sm text-pretty"
			>
				<ScoreBadge
					className="mx-auto mb-2 jar-static-extra"
					score={product.score}
				/>
				{product.ingredients} · {product.additivesLabel}
				<span className="mt-1 text-brand-forest-foreground/90 jar-static-extra">
					{product.stores.join(" · ")}
				</span>
			</p>
		</figure>
	);
}
