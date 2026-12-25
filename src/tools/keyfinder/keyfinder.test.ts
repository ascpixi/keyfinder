import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { analyze, type Analysis } from "./analysis.ts";
import { BEATS_PER_BAR, startOfBar, UnreadableFileError } from "./notes.ts";
import { readNotes } from "./read-notes.ts";

function fixture(name: string): Uint8Array {
    return new Uint8Array(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));
}

function midi(...trackEvents: number[]): Uint8Array {
    const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96];
    const length = trackEvents.length;
    const lengthBytes = [length >>> 24, length >>> 16, length >>> 8, length].map(n => n & 0xff);
    const track = [0x4d, 0x54, 0x72, 0x6b, ...lengthBytes];

    return new Uint8Array([...header, ...track, ...trackEvents]);
}

test("reads notes from an FL Studio 21 score", () => {
    const notes = readNotes(fixture("royal-road-c-major.fsc"));

    assert.equal(notes.length, 13);
    assert.deepEqual(notes[0], { start: 0, length: 4, pitch: 53 });
});

test("reads notes from an FL Studio 25 score", () => {
    const notes = readNotes(fixture("fl25-sampler.fsc"));

    assert.equal(notes.length, 9);
    assert.deepEqual(notes[0], { start: 0.5, length: 0.5, pitch: 63 });
});

test("reads MIDI notes with running status and zero-velocity note-offs", () => {
    const notes = readNotes(midi(
        0x00, 0x90, 60, 100,
        0x60, 64, 100,
        0x60, 60, 0,
        0x00, 0x80, 64, 0,
        0x00, 0xff, 0x2f, 0x00,
    ));

    assert.deepEqual(notes, [
        { pitch: 60, start: 0, length: 2 },
        { pitch: 64, start: 1, length: 1 },
    ]);
});

test("ignores the MIDI drum channel", () => {
    const notes = readNotes(midi(
        0x00, 0x99, 36, 100,
        0x00, 0x90, 57, 100,
        0x60, 0x89, 36, 0,
        0x00, 0x80, 57, 0,
    ));

    assert.deepEqual(notes.map(note => note.pitch), [57]);
});

test("rejects files that aren't scores", () => {
    assert.throws(() => readNotes(new TextEncoder().encode("RIFF....WAVE")), UnreadableFileError);
});

function expectVerdict<V extends Analysis["verdict"]>(
    analysis: Analysis,
    verdict: V,
): Extract<Analysis, { verdict: V }> {
    assert.equal(analysis.verdict, verdict);
    return analysis as Extract<Analysis, { verdict: V }>;
}

function keysOf(analysis: Analysis) {
    return expectVerdict(analysis, "in-key").keys;
}

function bars(firstBar: number, pitches: number[]) {
    return pitches.map((pitch, i) => ({ pitch, start: startOfBar(firstBar) + i / 2, length: 0.5 }));
}

test("lists only keys that contain every note, best fit first", () => {
    const keys = keysOf(analyze(readNotes(fixture("smooth-dnb.fsc"))));

    assert.deepEqual(keys.map(key => key.name), ["F# minor", "A major"]);
    assert.deepEqual(keys[1].scale, ["A", "B", "C#", "D", "E", "F#", "G#"]);
});

test("accepts the raised seventh in minor keys", () => {
    const keys = keysOf(analyze(bars(1, [57, 59, 60, 62, 64, 65, 68, 69])));

    assert.deepEqual(keys.map(key => key.name), ["A minor"]);
});

test("names keys with their Camelot code and spells flat keys with flats", () => {
    const [key] = keysOf(analyze(bars(1, [65, 67, 69, 70, 72, 74, 76, 65, 65, 72])));

    assert.equal(key.name, "F major");
    assert.equal(key.camelot, "7B");
    assert.deepEqual(key.scale, ["F", "G", "A", "Bb", "C", "D", "E"]);
});

test("finds a key change at a bar line", () => {
    const cMajor = [60, 64, 67, 72, 65, 69, 72, 77, 67, 71, 74, 79, 60, 62, 64, 60];
    const ebMajor = [63, 67, 70, 75, 68, 72, 75, 80, 70, 74, 77, 82, 63, 65, 67, 63];
    const analysis = analyze([
        ...bars(1, cMajor),
        ...bars(3, cMajor),
        ...bars(5, ebMajor),
        ...bars(7, ebMajor),
    ]);

    const { sections } = expectVerdict(analysis, "key-change");
    const summary = sections.map(section => [
        section.firstBar,
        section.lastBar,
        section.keys[0].name,
    ]);

    assert.deepEqual(summary, [[1, 4, "C major"], [5, 8, "Eb major"]]);
});

test("says random notes aren't in a key, and names the closest keys", () => {
    const { closest } = expectVerdict(analyze(readNotes(fixture("fl25-sampler.fsc"))), "no-key");

    assert.equal(closest[0].name, "E major");
    assert.deepEqual(closest[0].outsiders, ["A#"]);
});

function chords(...voicings: number[][]) {
    return voicings.flatMap((pitches, bar) => pitches.map(pitch => ({
        pitch,
        start: bar * BEATS_PER_BAR,
        length: BEATS_PER_BAR,
    })));
}

test("recognizes parallel harmony", () => {
    const analysis = expectVerdict(analyze(chords(
        [53, 56, 60, 63, 67],
        [49, 52, 56, 59, 63],
        [51, 54, 58, 61, 65],
        [56, 59, 63, 66, 70],
    )), "parallel");

    assert.equal(analysis.quality, "m9");
    assert.deepEqual(analysis.chords.map(chord => chord.name), ["Fm9", "C#m9", "Ebm9", "G#m9"]);
    assert.deepEqual(analysis.chords[0].scales[0].notes, ["F", "G", "Ab", "Bb", "C", "D", "Eb"]);
});

test("names chords and their scales when a progression leaves the key", () => {
    const analysis = expectVerdict(analyze(chords(
        [50, 53, 57, 60],
        [55, 59, 62, 65],
        [48, 52, 55, 59],
        [51, 55, 58, 62],
    )), "chords");

    assert.deepEqual(analysis.chords.map(chord => chord.name), ["Dm7", "G7", "Cmaj7", "Ebmaj7"]);
    assert.deepEqual(
        analysis.chords.map(chord => chord.scales[0].name),
        ["D Dorian", "G Mixolydian", "C major", "Eb major"],
    );
});

test("names a key with a borrowed chord and where it's borrowed", () => {
    const { keys, passages } = expectVerdict(analyze(readNotes(fixture("borrowed-neapolitan.fsc"))), "borrowed");

    assert.equal(keys[0].name, "F minor");
    assert.deepEqual(keys[0].outsiders, ["Gb"]);
    assert.deepEqual(passages, [{ firstBar: 13, lastBar: 16 }]);
});
