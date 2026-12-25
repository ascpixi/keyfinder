import { findProgression, type Chord } from "./chords.ts";
import { fitKeys, pitchClassWeights, type KeyFit } from "./keys.ts";
import { barAt, BEATS_PER_BAR, emptyWeights, endOf, pitchClassOf, type Note } from "./notes.ts";

export type Analysis =
    | { verdict: "in-key"; keys: KeyFit[] }
    | { verdict: "key-change"; sections: Section[] }
    | { verdict: "borrowed"; keys: KeyFit[]; passages: Passage[] }
    | { verdict: "parallel"; quality: string; chords: Chord[] }
    | { verdict: "chords"; chords: Chord[] }
    | { verdict: "no-key"; closest: KeyFit[] };

export interface Section {
    firstBar: number;
    lastBar: number;
    keys: KeyFit[];
}

export interface Passage {
    firstBar: number;
    lastBar: number;
}

interface Path {
    sections: Section[];
    fit: number;
}

const MIN_SECTION_BARS = 2;
const MIN_SECTION_PITCH_CLASSES = 5;
const MIN_SECTION_FIT = 0.5;
const MAX_BORROWED_SHARE = 0.08;
const MIN_CHORDS = 3;
const MIN_RECOGNIZED_SHARE = 0.75;

export function analyze(notes: Note[]): Analysis {
    const fits = fitKeys(pitchClassWeights(notes));
    const keys = inKey(fits);

    if (keys.length > 0)
        return { verdict: "in-key", keys };

    const sections = findKeyChanges(notes);

    if (sections)
        return { verdict: "key-change", sections };

    const borrowing = fits
        .filter(fit => fit.outsideShare <= MAX_BORROWED_SHARE)
        .sort((a, b) => a.outsideShare - b.outsideShare || b.fit - a.fit);

    if (borrowing.length > 0) {
        return {
            verdict: "borrowed",
            keys: borrowing,
            passages: passagesUsing(notes, borrowing[0].outsiderPitchClasses),
        };
    }

    const chords = progression(notes);

    if (chords && isParallel(chords))
        return { verdict: "parallel", quality: chords[0].quality, chords };

    if (chords)
        return { verdict: "chords", chords };

    return { verdict: "no-key", closest: closestKeys(fits) };
}

function inKey(fits: KeyFit[]): KeyFit[] {
    return fits.filter(fit => fit.outsiders.length === 0);
}

function closestKeys(fits: KeyFit[]): KeyFit[] {
    return fits.filter(fit => fit.outsiders.length === fits[0].outsiders.length);
}

// We split the piece at bar lines into the fewest sections that each clearly sit in one
// key. If there are several ways to do that, we prefer the one whose sections fit their
// keys best.
function findKeyChanges(notes: Note[]): Section[] | undefined {
    const barWeights = cumulativeBarWeights(notes);
    const barCount = barWeights.length - 1;
    const best: (Path | undefined)[] = [{ sections: [], fit: 0 }];

    for (let end = MIN_SECTION_BARS; end <= barCount; end++) {
        for (let start = 0; start <= end - MIN_SECTION_BARS; start++) {
            const before = best[start];
            if (!before)
                continue;

            const section = clearSection(barWeights, start, end);
            if (!section)
                continue;

            const path = {
                sections: [...before.sections, section],
                fit: before.fit + section.keys[0].fit,
            };

            if (isBetter(path, best[end])) {
                best[end] = path;
            }
        }
    }

    const sections = best[barCount]?.sections;

    return sections && sections.length > 1 ? sections : undefined;
}

function progression(notes: Note[]): Chord[] | undefined {
    const { chords, recognizedShare } = findProgression(notes);

    if (chords.length < MIN_CHORDS || recognizedShare < MIN_RECOGNIZED_SHARE)
        return undefined;

    return chords;
}

function barsCovered(note: Note): number[] {
    const first = barAt(note.start);
    const last = Math.ceil(endOf(note) / BEATS_PER_BAR);

    const count = Math.max(last - first + 1, 1);

    return Array.from({ length: count }, (_, index) => first + index);
}

function passagesUsing(notes: Note[], pitchClasses: number[]): Passage[] {
    const covered = notes
        .filter(note => pitchClasses.includes(pitchClassOf(note.pitch)))
        .flatMap(barsCovered);

    const bars = [...new Set(covered)].sort((a, b) => a - b);
    const passages: Passage[] = [];

    for (const bar of bars) {
        const last = passages.at(-1);

        if (last && last.lastBar === bar - 1) {
            last.lastBar = bar;
        } else {
            passages.push({ firstBar: bar, lastBar: bar });
        }
    }

    return passages;
}

function isParallel(chords: Chord[]): boolean {
    const roots = new Set(chords.map(chord => chord.root));

    return roots.size > 1 && chords.every(chord => chord.quality === chords[0].quality);
}

function cumulativeBarWeights(notes: Note[]): number[][] {
    const barCount = barAt(Math.max(...notes.map(note => note.start)));
    const cumulative = [emptyWeights()];

    for (let bar = 1; bar <= barCount; bar++) {
        const weights = pitchClassWeights(notes.filter(note => barAt(note.start) === bar));
        const before = cumulative[bar - 1];

        cumulative.push(before.map((total, pitchClass) => total + weights[pitchClass]));
    }

    return cumulative;
}

function clearSection(barWeights: number[][], start: number, end: number): Section | undefined {
    const before = barWeights[start];
    const weights = barWeights[end].map((total, pitchClass) => total - before[pitchClass]);

    const pitchClassCount = weights.filter(weight => weight > 0).length;
    if (pitchClassCount < MIN_SECTION_PITCH_CLASSES)
        return undefined;

    const keys = inKey(fitKeys(weights));
    if (keys.length === 0 || keys[0].fit < MIN_SECTION_FIT)
        return undefined;

    return { firstBar: start + 1, lastBar: end, keys };
}

function isBetter(path: Path, current: Path | undefined): boolean {
    if (!current)
        return true;

    if (path.sections.length !== current.sections.length)
        return path.sections.length < current.sections.length;

    return path.fit > current.fit;
}
