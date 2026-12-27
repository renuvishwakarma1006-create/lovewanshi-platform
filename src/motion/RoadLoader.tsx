/** Waiting: a gold light runs along a short road line (instead of a spinning ring). Decoration; the text beside it says what loads. */
export const RoadLoader = ({ wide }: { wide?: boolean }) => <span className={wide ? 'road-loader wide' : 'road-loader'} aria-hidden><i /></span>;
