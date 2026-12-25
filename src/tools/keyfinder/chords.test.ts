import assert from "node:assert/strict";
import { test } from "node:test";
import { findProgression } from "./chords.ts";
import { BEATS_PER_BAR, type Note } from "./notes.ts";

function held(...voicings: number[][]): Note[] {
    return voicings.flatMap((pitches, bar) => pitches.map(pitch => ({
        pitch,
        start: bar * BEATS_PER_BAR,
        length: BEATS_PER_BAR,
    })));
}

function arpeggiated(...voicings: number[][]): Note[] {
    return voicings.flatMap((pitches, bar) => Array.from({ length: 8 }, (_, step) => ({
        pitch: pitches[step % pitches.length],
        start: bar * BEATS_PER_BAR + step / 2,
        length: 0.5,
    })));
}

function names(notes: Note[]): string[] {
    return findProgression(notes).chords.map(chord => chord.name);
}

const VOICINGS: [string, number[]][] = [
    ["C", [48, 52, 55, 60]],
    ["Cm", [48, 55, 60, 63]],
    ["Cmaj7", [48, 52, 55, 59]],
    ["Cmaj9", [48, 52, 59, 62, 67]],
    ["C6/9", [48, 52, 57, 62, 67]],
    ["Cmaj7#11", [48, 52, 59, 66]],
    ["Dm7", [50, 53, 57, 60]],
    ["Dm9", [50, 53, 60, 64, 69]],
    ["Dm11", [50, 60, 65, 67, 69]],
    ["Bm7b5", [47, 50, 53, 57]],
    ["Bdim7", [47, 50, 53, 56]],
    ["Em(maj7)", [40, 55, 59, 63]],
    ["G7", [43, 53, 59, 62]],
    ["G9", [43, 53, 57, 59, 62]],
    ["G13", [43, 53, 59, 64]],
    ["G7sus4", [43, 50, 53, 60]],
    ["G7b9", [43, 53, 56, 59]],
    ["G7#9", [43, 53, 58, 59]],
    ["G7b5", [43, 53, 59, 61]],
    ["G7#11", [43, 53, 59, 61, 62]],
    ["G7#5", [43, 53, 59, 63]],
    ["G7b13", [43, 53, 59, 62, 63]],
    ["G7#9b13", [43, 53, 58, 59, 63]],
    ["Db7#11", [37, 53, 56, 59, 67]],
    ["Ebmaj7", [39, 50, 55, 58]],
    ["Fm6", [41, 56, 60, 62]],
    ["C/E", [40, 55, 60, 64]],
    ["F/A", [45, 60, 65, 69]],
];

for (const [name, voicing] of VOICINGS) {
    test(`names ${name}`, () => {
        assert.deepEqual(names(held(voicing)), [name]);
    });
}

test("reads a ii-V-I played as block chords", () => {
    const notes = held([50, 60, 65, 69], [43, 59, 65, 69], [48, 59, 64, 67]);

    assert.deepEqual(names(notes), ["Dm7", "G9", "Cmaj7"]);
});

test("reads a ii-V-I with altered dominant", () => {
    const notes = held([50, 60, 65, 69], [43, 59, 65, 68], [48, 57, 64, 67]);

    assert.deepEqual(names(notes), ["Dm7", "G7b9", "C6"]);
});

test("reads the chord implied by an arpeggio", () => {
    const notes = arpeggiated(
        [48, 52, 55, 60],
        [53, 57, 60, 65],
        [55, 59, 62, 65],
        [48, 52, 55, 60],
    );

    assert.deepEqual(names(notes), ["C", "F", "G7", "C"]);
});

test("reads a chord change every half bar", () => {
    const notes = [[50, 53, 57, 60], [55, 59, 62, 65]].flatMap((pitches, half) =>
        pitches.map(pitch => ({ pitch, start: half * 2, length: 2 })));

    assert.deepEqual(names(notes), ["Dm7", "G7"]);
});

test("ignores passing melody notes over a held chord", () => {
    const chord = [48, 52, 55].map(pitch => ({ pitch, start: 0, length: 4 }));
    const melody = [72, 74, 76, 77, 79, 77, 76, 74].map((pitch, step) => ({
        pitch,
        start: step / 2,
        length: 0.5,
    }));

    assert.deepEqual(names([...chord, ...melody]), ["C"]);
});

test("keeps a held chord under a moving melody as one chord", () => {
    const chord = [41, 56, 60, 63].map(pitch => ({ pitch, start: 0, length: 8 }));
    const melody = [80, 79, 77, 72].map((pitch, step) => ({ pitch, start: 1 + step * 2, length: 2 }));

    assert.deepEqual(names([...chord, ...melody]), ["Fm7"]);
});
