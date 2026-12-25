import { sum } from "../../util.ts";
import {
    barAt,
    BEATS_PER_BAR,
    emptyWeights,
    endOf,
    OCTAVE,
    pitchClassOf,
    type Note,
} from "./notes.ts";
import {
    ALTERED,
    DIMINISHED,
    DORIAN,
    HALF_WHOLE,
    LOCRIAN,
    LOCRIAN_NATURAL_2,
    LYDIAN,
    LYDIAN_AUGMENTED,
    LYDIAN_DOMINANT,
    MAJOR,
    MELODIC_MINOR,
    MINOR,
    MIXOLYDIAN,
    MIXOLYDIAN_FLAT_6,
    PHRYGIAN,
    PHRYGIAN_DOMINANT,
    WHOLE_TONE,
    scale,
    spellPitchClass,
    usesFlats,
    type Scale,
    type ScaleType,
} from "./scales.ts";

export interface Chord {
    name: string;
    quality: string;
    root: number;
    tones: number[];
    start: number;
    end: number;
    bar: number;
    scales: Scale[];
}

export interface Progression {
    chords: Chord[];
    recognizedShare: number;
}

interface ChordType {
    symbol: string;
    intervals: number[];
    scales: ScaleType[];
}

interface Candidate {
    type: ChordType;
    root: number;
    bass: number;
    cost: number;
}

interface Span {
    weights: number[];
    bass: number;
}

interface Segment {
    start: number;
    end: number;
    candidate?: Candidate;
    harmonic: boolean;
    weight: number;
}

interface Path {
    segments: Segment[];
    cost: number;
}

const WINDOW_BEATS = BEATS_PER_BAR / 2;
const WINDOWS_PER_BAR = BEATS_PER_BAR / WINDOW_BEATS;
const MAX_SPAN_WINDOWS = 8;
const SEGMENT_COST = 0.5;
const PRESENT_SHARE = 0.15;
const MIN_CHORD_TONE_SHARE = 0.7;
const MISSING_TONE_COST = 1;
const EXTENSION_COST = 0.5;
const TRIAD_SIZE = 3;

// This is how much we prefer a chord for having the bass on its root, third or fifth, as a
// share of the sound it has to explain.
const BASS_PREFERENCE = new Map([[0, 0.1], [3, 0.05], [4, 0.05], [7, 0.03]]);
const MINOR_THIRD = 3;
const FIFTH = 7;

const CHORD_TYPES: ChordType[] = [
    { symbol: "", intervals: [0, 4, 7], scales: [MAJOR, LYDIAN, MIXOLYDIAN] },
    { symbol: "m", intervals: [0, 3, 7], scales: [DORIAN, MINOR, PHRYGIAN] },
    { symbol: "dim", intervals: [0, 3, 6], scales: [LOCRIAN, DIMINISHED] },
    { symbol: "aug", intervals: [0, 4, 8], scales: [WHOLE_TONE, LYDIAN_AUGMENTED] },
    { symbol: "sus2", intervals: [0, 2, 7], scales: [MIXOLYDIAN, DORIAN] },
    { symbol: "sus4", intervals: [0, 5, 7], scales: [MIXOLYDIAN, DORIAN] },
    { symbol: "sus2sus4", intervals: [0, 2, 5, 7], scales: [MIXOLYDIAN, DORIAN] },
    { symbol: "6", intervals: [0, 4, 7, 9], scales: [MAJOR, LYDIAN] },
    { symbol: "m6", intervals: [0, 3, 7, 9], scales: [DORIAN, MELODIC_MINOR] },
    { symbol: "add9", intervals: [0, 2, 4, 7], scales: [MAJOR, LYDIAN, MIXOLYDIAN] },
    { symbol: "m(add9)", intervals: [0, 2, 3, 7], scales: [DORIAN, MINOR] },
    { symbol: "add11", intervals: [0, 4, 5, 7], scales: [MAJOR, MIXOLYDIAN] },
    { symbol: "add#11", intervals: [0, 4, 6, 7], scales: [LYDIAN] },
    { symbol: "add9#11", intervals: [0, 2, 4, 6, 7], scales: [LYDIAN] },
    { symbol: "m(add11)", intervals: [0, 3, 5, 7], scales: [DORIAN, MINOR] },
    { symbol: "6/9", intervals: [0, 2, 4, 7, 9], scales: [MAJOR, LYDIAN] },
    { symbol: "m6/9", intervals: [0, 2, 3, 7, 9], scales: [DORIAN, MELODIC_MINOR] },
    { symbol: "maj7", intervals: [0, 4, 7, 11], scales: [MAJOR, LYDIAN] },
    { symbol: "maj7sus2", intervals: [0, 2, 7, 11], scales: [MAJOR, LYDIAN] },
    { symbol: "maj9", intervals: [0, 2, 4, 7, 11], scales: [MAJOR, LYDIAN] },
    { symbol: "maj7#11", intervals: [0, 4, 6, 7, 11], scales: [LYDIAN] },
    { symbol: "maj9#11", intervals: [0, 2, 4, 6, 7, 11], scales: [LYDIAN] },
    { symbol: "maj13", intervals: [0, 2, 4, 7, 9, 11], scales: [MAJOR, LYDIAN] },
    { symbol: "maj7#5", intervals: [0, 4, 8, 11], scales: [LYDIAN_AUGMENTED] },
    { symbol: "m7", intervals: [0, 3, 7, 10], scales: [DORIAN, MINOR, PHRYGIAN] },
    { symbol: "m9", intervals: [0, 2, 3, 7, 10], scales: [DORIAN, MINOR] },
    { symbol: "m11", intervals: [0, 3, 5, 7, 10], scales: [DORIAN, MINOR] },
    { symbol: "m11", intervals: [0, 2, 3, 5, 7, 10], scales: [DORIAN, MINOR] },
    { symbol: "m13", intervals: [0, 2, 3, 7, 9, 10], scales: [DORIAN] },
    { symbol: "m(maj7)", intervals: [0, 3, 7, 11], scales: [MELODIC_MINOR] },
    { symbol: "m(maj9)", intervals: [0, 2, 3, 7, 11], scales: [MELODIC_MINOR] },
    { symbol: "m7b5", intervals: [0, 3, 6, 10], scales: [LOCRIAN, LOCRIAN_NATURAL_2] },
    { symbol: "m9b5", intervals: [0, 2, 3, 6, 10], scales: [LOCRIAN_NATURAL_2] },
    { symbol: "dim7", intervals: [0, 3, 6, 9], scales: [DIMINISHED] },
    { symbol: "7", intervals: [0, 4, 7, 10], scales: [MIXOLYDIAN, LYDIAN_DOMINANT] },
    { symbol: "9", intervals: [0, 2, 4, 7, 10], scales: [MIXOLYDIAN, LYDIAN_DOMINANT] },
    { symbol: "13", intervals: [0, 4, 7, 9, 10], scales: [MIXOLYDIAN] },
    { symbol: "13", intervals: [0, 2, 4, 7, 9, 10], scales: [MIXOLYDIAN] },
    { symbol: "7sus2", intervals: [0, 2, 7, 10], scales: [MIXOLYDIAN, DORIAN] },
    { symbol: "7sus4", intervals: [0, 5, 7, 10], scales: [MIXOLYDIAN, DORIAN] },
    { symbol: "9sus4", intervals: [0, 2, 5, 7, 10], scales: [MIXOLYDIAN, DORIAN] },
    { symbol: "13sus4", intervals: [0, 5, 7, 9, 10], scales: [MIXOLYDIAN] },
    { symbol: "7sus4b9", intervals: [0, 1, 5, 7, 10], scales: [PHRYGIAN] },
    { symbol: "7b9", intervals: [0, 1, 4, 7, 10], scales: [HALF_WHOLE, PHRYGIAN_DOMINANT] },
    { symbol: "7#9", intervals: [0, 3, 4, 7, 10], scales: [ALTERED, HALF_WHOLE] },
    { symbol: "7#11", intervals: [0, 4, 6, 7, 10], scales: [LYDIAN_DOMINANT] },
    { symbol: "9#11", intervals: [0, 2, 4, 6, 7, 10], scales: [LYDIAN_DOMINANT] },
    { symbol: "7b13", intervals: [0, 4, 7, 8, 10], scales: [MIXOLYDIAN_FLAT_6, ALTERED] },
    { symbol: "7#5", intervals: [0, 4, 8, 10], scales: [WHOLE_TONE, ALTERED] },
    { symbol: "7b5", intervals: [0, 4, 6, 10], scales: [WHOLE_TONE, ALTERED] },
    { symbol: "7b9b13", intervals: [0, 1, 4, 8, 10], scales: [ALTERED, PHRYGIAN_DOMINANT] },
    { symbol: "7#9b13", intervals: [0, 3, 4, 8, 10], scales: [ALTERED] },
    { symbol: "7#9#11", intervals: [0, 3, 4, 6, 10], scales: [ALTERED] },
    { symbol: "13b9", intervals: [0, 1, 4, 9, 10], scales: [HALF_WHOLE] },
];

// We split the piece on a half-bar grid into the spans that each fit one chord best. Every
// extra span costs a little, so that we read melody notes over a held chord, or the notes
// of an arpeggio, as one chord instead of many.
export function findProgression(notes: Note[]): Progression {
    const windows = windowSpans(notes);
    const voice = averageVoice(windows);
    const best: (Path | undefined)[] = [{ segments: [], cost: 0 }];

    for (let end = 1; end <= windows.length; end++) {
        for (let start = Math.max(0, end - MAX_SPAN_WINDOWS); start < end; start++) {
            const before = best[start]!;
            const current = best[end];
            const segment = analyzeSpan(windows, start, end);
            const cost = before.cost + segmentCost(segment) + SEGMENT_COST * voice;

            if (!current || cost < current.cost) {
                best[end] = { segments: [...before.segments, segment], cost };
            }
        }
    }

    const segments = best[windows.length]?.segments ?? [];
    const harmonic = segments.filter(segment => segment.harmonic);
    const recognized = harmonic.filter(segment => segment.candidate);
    const harmonicWeight = sum(harmonic.map(segment => segment.weight));
    const recognizedWeight = sum(recognized.map(segment => segment.weight));

    return {
        chords: mergeRepeats(recognized.map(chordOf)),
        recognizedShare: harmonic.length === 0 ? 0 : recognizedWeight / harmonicWeight,
    };
}

export function chordChanges(notes: Note[]): Chord[] {
    const { chords } = findProgression(notes);

    return chords.length > 1 ? chords : [];
}

function windowSpans(notes: Note[]): Span[] {
    const count = Math.ceil(Math.max(...notes.map(endOf)) / WINDOW_BEATS);

    return Array.from({ length: count }, (_, index) => {
        const start = index * WINDOW_BEATS;
        return soundingBetween(notes, start, start + WINDOW_BEATS);
    });
}

function soundingBetween(notes: Note[], start: number, end: number): Span {
    const weights = emptyWeights();
    let lowest = Infinity;

    for (const note of notes) {
        const overlap = Math.min(endOf(note), end) - Math.max(note.start, start);

        if (overlap > 0) {
            weights[pitchClassOf(note.pitch)] += overlap;
            lowest = Math.min(lowest, note.pitch);
        }
    }

    return { weights, bass: lowest };
}

function analyzeSpan(windows: Span[], start: number, end: number): Segment {
    const spans = windows.slice(start, end);
    const weights = emptyWeights().map((_, pitchClass) =>
        sum(spans.map(span => span.weights[pitchClass])),
    );
    const harmonic = present(weights).length >= TRIAD_SIZE;

    const bass = bassOf(windows, start, end);

    return {
        start: start * WINDOW_BEATS,
        end: end * WINDOW_BEATS,
        candidate: harmonic ? bestCandidate(spans, weights, bass) : undefined,
        harmonic,
        weight: sum(weights),
    };
}

// A short bass note keeps ringing in the ear, so if everything in the span sits an octave
// or more above the bass of the bar before, we still count that bass.
function bassOf(windows: Span[], start: number, end: number): number {
    const lowest = lowestBass(windows.slice(start, end));
    const before = lowestBass(windows.slice(Math.max(0, start - WINDOWS_PER_BAR), start));

    return pitchClassOf(lowest - before >= OCTAVE ? before : lowest);
}

function lowestBass(spans: Span[]): number {
    return Math.min(...spans.map(span => span.bass));
}

function segmentCost(segment: Segment): number {
    if (!segment.harmonic)
        return 0;

    return segment.candidate?.cost ?? segment.weight;
}

// This is the weight one pitch class typically carries in a window. We scale every cost by
// it, so that dense chords and lone melodies are judged alike.
function averageVoice(windows: Span[]): number {
    const sounding = windows.filter(span => sum(span.weights) > 0);

    return sum(sounding.map(voiceWeight)) / Math.max(sounding.length, 1);
}

function voiceWeight(span: Span): number {
    return sum(span.weights) / span.weights.filter(weight => weight > 0).length;
}

function present(weights: number[]): number[] {
    const threshold = Math.max(...weights) * PRESENT_SHARE;

    return weights.flatMap((weight, pitchClass) =>
        weight > 0 && weight >= threshold ? [pitchClass] : [],
    );
}

// We only consider a chord if all of its tones sound somewhere in the span, though the
// fifth may be left out. The chord then pays for:
// - every note it doesn't explain,
// - each of its tones that's missing from a stretch of the span, so that a big chord can't
//   swallow two small ones,
// - each tone beyond a triad, so that a passing note doesn't turn into an extension.
//
// Among equals, the chord with the bass on its root wins.
function bestCandidate(
    spans: Span[],
    weights: number[],
    bass: number,
): Candidate | undefined {
    const sounding = present(weights);
    const total = sum(weights);
    let best: { candidate: Candidate; rank: number } | undefined;

    for (const root of sounding) {
        for (const type of CHORD_TYPES) {
            const tones = chordTones(root, type);
            const required = tones.filter(tone => tone !== pitchClassOf(root + FIFTH));

            if (!required.every(tone => sounding.includes(tone)))
                continue;

            const covered = sum(tones.map(tone => weights[tone]));

            if (covered / total < MIN_CHORD_TONE_SHARE)
                continue;

            const extensionCount = Math.max(tones.length - TRIAD_SIZE, 0);
            const extensionCost = extensionCount * EXTENSION_COST * total / sounding.length;
            const missingCost = missingTones(spans, required) * MISSING_TONE_COST;
            const cost = total - covered + missingCost + extensionCost;

            const bassPreference = BASS_PREFERENCE.get(pitchClassOf(bass - root)) ?? 0;
            const rank = cost - bassPreference * total;

            if (!best || rank < best.rank) {
                best = { candidate: { type, root, bass, cost }, rank };
            }
        }
    }

    return best?.candidate;
}

function missingTones(spans: Span[], tones: number[]): number {
    const costs = spans
        .filter(span => sum(span.weights) > 0)
        .map(span => {
            const missing = tones.filter(tone => span.weights[tone] === 0);
            return missing.length * voiceWeight(span);
        });

    return sum(costs);
}

function chordTones(root: number, type: ChordType): number[] {
    return type.intervals.map(interval => pitchClassOf(root + interval));
}

function chordOf(segment: Segment): Chord {
    const { type, root, bass } = segment.candidate!;
    const parentScale = type.intervals.includes(MINOR_THIRD) ? MINOR : MAJOR;
    const rootName = scale(root, parentScale).notes[0];
    const scales = type.scales.map(scaleType => scale(root, scaleType, rootName));
    const slash = bass === root ? "" : `/${bassName(bass, scales[0])}`;

    return {
        name: rootName + type.symbol + slash,
        quality: type.symbol,
        root,
        tones: chordTones(root, type),
        start: segment.start,
        end: segment.end,
        bar: barAt(segment.start),
        scales,
    };
}

function bassName(bass: number, chordScale: Scale): string {
    return spellPitchClass(bass, usesFlats(chordScale.notes));
}

function mergeRepeats(chords: Chord[]): Chord[] {
    const merged: Chord[] = [];

    for (const chord of chords) {
        const previous = merged.at(-1);

        if (previous?.name === chord.name && previous.end === chord.start) {
            previous.end = chord.end;
        } else {
            merged.push({ ...chord });
        }
    }

    return merged;
}
