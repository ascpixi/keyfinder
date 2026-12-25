import { sum } from "../../util.ts";
import { emptyWeights, OCTAVE, pitchClassOf, type Note } from "./notes.ts";
import { MAJOR, MINOR, scale, spellPitchClass, usesFlats, type ScaleType } from "./scales.ts";

export interface KeyFit {
    name: string;
    camelot: string;
    scale: string[];
    pitchClasses: number[];
    outsiders: string[];
    outsiderPitchClasses: number[];
    outsideShare: number;
    fit: number;
}

interface Key {
    tonic: number;
    type: ScaleType;
}

const LEADING_TONE = 11;
const RELATIVE_MAJOR = 3;
const MIN_NOTE_WEIGHT = 1 / 16;

// These are Krumhansl & Kessler's probe-tone ratings: how well each pitch class, counted
// up from the tonic, was heard to belong to the key.
const PROFILES = new Map<ScaleType, number[]>([
    [MAJOR, [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]],
    [MINOR, [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]],
]);

const ALL_KEYS: Key[] = [MAJOR, MINOR].flatMap(type =>
    Array.from({ length: OCTAVE }, (_, tonic) => ({ tonic, type })),
);

export function pitchClassWeights(notes: Note[]): number[] {
    const weights = emptyWeights();

    for (const note of notes) {
        weights[pitchClassOf(note.pitch)] += Math.max(note.length, MIN_NOTE_WEIGHT);
    }

    return weights;
}

export function fitKeys(weights: number[]): KeyFit[] {
    const used = weights.flatMap((weight, pitchClass) => (weight > 0 ? [pitchClass] : []));
    const total = sum(weights);

    return ALL_KEYS
        .map(key => ({
            key,
            outsiders: used.filter(pitchClass => !belongsTo(key, pitchClass)),
            fit: correlation(weights, rotate(PROFILES.get(key.type)!, key.tonic)),
        }))
        .sort((a, b) => a.outsiders.length - b.outsiders.length || b.fit - a.fit)
        .map(({ key, outsiders, fit }) => {
            const { name, notes, pitchClasses } = scale(key.tonic, key.type);
            const flats = usesFlats(notes);

            return {
                name,
                camelot: camelot(key),
                scale: notes,
                pitchClasses,
                outsiders: outsiders.map(pitchClass => spellPitchClass(pitchClass, flats)),
                outsiderPitchClasses: outsiders,
                outsideShare: sum(outsiders.map(pitchClass => weights[pitchClass])) / total,
                fit,
            };
        });
}

function belongsTo(key: Key, pitchClass: number): boolean {
    const step = pitchClassOf(pitchClass - key.tonic);

    return key.type.steps.includes(step) || (key.type === MINOR && step === LEADING_TONE);
}

function rotate(profile: number[], tonic: number): number[] {
    return profile.map((_, pitchClass) => profile[pitchClassOf(pitchClass - tonic)]);
}

function correlation(xs: number[], ys: number[]): number {
    const meanX = mean(xs);
    const meanY = mean(ys);
    let covariance = 0;
    let varianceX = 0;
    let varianceY = 0;

    for (let i = 0; i < xs.length; i++) {
        const deviationX = xs[i] - meanX;
        const deviationY = ys[i] - meanY;
        covariance += deviationX * deviationY;
        varianceX += deviationX * deviationX;
        varianceY += deviationY * deviationY;
    }

    return covariance / Math.sqrt(varianceX * varianceY) || 0;
}

function mean(values: number[]): number {
    return sum(values) / values.length;
}

function camelot(key: Key): string {
    const isMajor = key.type === MAJOR;
    const majorTonic = isMajor ? key.tonic : pitchClassOf(key.tonic + RELATIVE_MAJOR);

    const fifthsAboveC = (majorTonic * 7) % 12;
    const hour = ((fifthsAboveC + 7) % 12) + 1;

    return `${hour}${isMajor ? "B" : "A"}`;
}
