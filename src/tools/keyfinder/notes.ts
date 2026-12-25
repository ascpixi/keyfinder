export interface Note {
    pitch: number;
    start: number;
    length: number;
}

export class UnreadableFileError extends Error {}

export const BEATS_PER_BAR = 4;
export const OCTAVE = 12;

export const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

export function pitchClassOf(pitch: number): number {
    return ((pitch % OCTAVE) + OCTAVE) % OCTAVE;
}

export function emptyWeights(): number[] {
    return new Array<number>(OCTAVE).fill(0);
}

export function endOf(note: Note): number {
    return note.start + note.length;
}

export function startOfBar(bar: number): number {
    return (bar - 1) * BEATS_PER_BAR;
}

export function barAt(beat: number): number {
    return Math.floor(beat / BEATS_PER_BAR) + 1;
}
