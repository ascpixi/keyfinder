import { readFlScore } from "./fl-score.ts";
import { readMidi } from "./midi.ts";
import { UnreadableFileError, type Note } from "./notes.ts";

export function readNotes(bytes: Uint8Array): Note[] {
    const notes = readerFor(bytes)(bytes);

    if (notes.length === 0)
        throw new UnreadableFileError("This score has no notes.");

    return notes;
}

function readerFor(bytes: Uint8Array): (bytes: Uint8Array) => Note[] {
    const magic = String.fromCharCode(...bytes.subarray(0, 4));

    if (magic === "FLhd")
        return readFlScore;

    if (magic === "MThd")
        return readMidi;

    throw new UnreadableFileError("This isn't an FL Studio score or a MIDI file.");
}
