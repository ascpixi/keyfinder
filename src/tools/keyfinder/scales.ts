import { sum } from "../../util.ts";
import { pitchClassOf } from "./notes.ts";

export interface ScaleType {
    name: string;
    steps: number[];
}

export interface Scale {
    name: string;
    notes: string[];
    pitchClasses: number[];
}

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL_PITCHES = [0, 2, 4, 5, 7, 9, 11];
const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const TRITONE = 6;
const FLAT_SIDE_TONICS = new Set([1, 3, 5, 8, 10]);

export const MAJOR: ScaleType = { name: "major", steps: [0, 2, 4, 5, 7, 9, 11] };
export const MINOR: ScaleType = { name: "minor", steps: [0, 2, 3, 5, 7, 8, 10] };
export const DORIAN: ScaleType = { name: "Dorian", steps: [0, 2, 3, 5, 7, 9, 10] };
export const PHRYGIAN: ScaleType = { name: "Phrygian", steps: [0, 1, 3, 5, 7, 8, 10] };
export const LYDIAN: ScaleType = { name: "Lydian", steps: [0, 2, 4, 6, 7, 9, 11] };
export const MIXOLYDIAN: ScaleType = { name: "Mixolydian", steps: [0, 2, 4, 5, 7, 9, 10] };
export const LOCRIAN: ScaleType = { name: "Locrian", steps: [0, 1, 3, 5, 6, 8, 10] };
export const MELODIC_MINOR: ScaleType = { name: "melodic minor", steps: [0, 2, 3, 5, 7, 9, 11] };
export const LYDIAN_DOMINANT: ScaleType = { name: "Lydian dominant", steps: [0, 2, 4, 6, 7, 9, 10] };
export const LYDIAN_AUGMENTED: ScaleType = { name: "Lydian augmented", steps: [0, 2, 4, 6, 8, 9, 11] };
export const PHRYGIAN_DOMINANT: ScaleType = { name: "Phrygian dominant", steps: [0, 1, 4, 5, 7, 8, 10] };
export const MIXOLYDIAN_FLAT_6: ScaleType = { name: "Mixolydian ♭6", steps: [0, 2, 4, 5, 7, 8, 10] };
export const LOCRIAN_NATURAL_2: ScaleType = { name: "Locrian ♮2", steps: [0, 2, 3, 5, 6, 8, 10] };
export const ALTERED: ScaleType = { name: "altered", steps: [0, 1, 3, 4, 6, 8, 10] };
export const WHOLE_TONE: ScaleType = { name: "whole tone", steps: [0, 2, 4, 6, 8, 10] };
export const DIMINISHED: ScaleType = { name: "diminished", steps: [0, 2, 3, 5, 6, 8, 9, 11] };
export const HALF_WHOLE: ScaleType = { name: "half-whole diminished", steps: [0, 1, 3, 4, 6, 7, 9, 10] };

export function scale(tonic: number, type: ScaleType, tonicName?: string): Scale {
    const notes = tonicName ? spellFrom(tonicName, tonic, type) : spell(tonic, type);
    const pitchClasses = type.steps.map(step => pitchClassOf(tonic + step));

    return { name: `${notes[0]} ${type.name}`, notes, pitchClasses };
}

export function spellPitchClass(pitchClass: number, preferFlats: boolean): string {
    return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[pitchClass];
}

export function usesFlats(notes: string[]): boolean {
    return notes.some(note => note.endsWith("b"));
}

// Seven-note scales get one letter per degree. We start from whichever spelling of the
// tonic needs fewer accidentals, and flats win a tie.
function spell(tonic: number, type: ScaleType): string[] {
    if (type.steps.length !== LETTERS.length) {
        const tonicName = spellPitchClass(tonic, FLAT_SIDE_TONICS.has(tonic));
        return spellFrom(tonicName, tonic, type);
    }

    const withFlats = spellFrom(FLAT_NAMES[tonic], tonic, type);
    const withSharps = spellFrom(SHARP_NAMES[tonic], tonic, type);

    return accidentals(withSharps) < accidentals(withFlats) ? withSharps : withFlats;
}

function spellFrom(tonicName: string, tonic: number, type: ScaleType): string[] {
    if (type.steps.length !== LETTERS.length) {
        const flats = tonicName.endsWith("b");
        return type.steps.map(step => spellPitchClass(pitchClassOf(tonic + step), flats));
    }

    const tonicLetter = LETTERS.indexOf(tonicName[0]);

    return type.steps.map((step, degree) => {
        const letter = (tonicLetter + degree) % LETTERS.length;
        const distance = tonic + step - NATURAL_PITCHES[letter];
        const offset = pitchClassOf(distance + TRITONE) - TRITONE;

        return LETTERS[letter] + (offset > 0 ? "#" : "b").repeat(Math.abs(offset));
    });
}

function accidentals(notes: string[]): number {
    return sum(notes.map(note => note.length - 1));
}
