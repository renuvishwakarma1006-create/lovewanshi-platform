/** The line figures in use (Hairline 0.5.1 by Lucas Marques, MIT). A file of its own, so it is fetched only when a figure is shown. */
import { basket, drawer, loupe, plot, plug, query, rail } from '@lucasmarkes/hairline';

export const FIGURES = { basket, drawer, loupe, plot, plug, query, rail };
export type FigureName = keyof typeof FIGURES;
