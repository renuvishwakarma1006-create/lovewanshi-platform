/** Decoration for emerald areas: a slow warm light, thin panes of glass that hang in it, and gold road lines with a light travelling along one of them. */
export function RoadLines() {
  const road = 'M-20,470 C150,455 210,330 330,300 S560,250 640,60';
  return (<>
    <span className="lights" aria-hidden data-loop><i /><i /><b /><b /><b /></span>
    <svg className="road pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 600 500" preserveAspectRatio="none" aria-hidden data-loop>
      <path className="draw" pathLength={1} d={road} opacity=".3" />
      <path className="draw" pathLength={1} d="M-20,505 C170,490 250,375 370,340 S600,290 690,100" opacity=".18" />
      <path className="draw" pathLength={1} d="M-20,432 C130,418 170,290 290,262 S520,210 590,20" opacity=".12" />
      <path className="car" pathLength={1} d={road} />
    </svg>
  </>);
}
