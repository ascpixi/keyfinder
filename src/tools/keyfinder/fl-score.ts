import { ByteReader } from "./bytes.ts";
import { UnreadableFileError, type Note } from "./notes.ts";

const NOTE_LIST_EVENT = 0xe0;
const NOTE_RECORD_SIZE = 24;

// The FLhd chunk holds a magic, the header length, the format and the channel count, and
// then the ticks per beat.
const TICKS_PER_BEAT_OFFSET = 12;

const NOTE_START_OFFSET = 0;
const NOTE_LENGTH_OFFSET = 8;
const NOTE_PITCH_OFFSET = 12;

export function readFlScore(bytes: Uint8Array): Note[] {
    const reader = new ByteReader(bytes);
    reader.offset = TICKS_PER_BEAT_OFFSET;
    const ticksPerBeat = reader.u16le();

    if (reader.ascii(4) !== "FLdt")
        throw new UnreadableFileError("This FL Studio score has no data.");

    const end = reader.u32le() + reader.offset;
    const records = findNoteList(reader, end);
    const notes: Note[] = [];

    for (let offset = 0; offset < records.length; offset += NOTE_RECORD_SIZE) {
        const record = new DataView(
            records.buffer,
            records.byteOffset + offset,
            NOTE_RECORD_SIZE,
        );

        notes.push({
            start: record.getUint32(NOTE_START_OFFSET, true) / ticksPerBeat,
            length: record.getUint32(NOTE_LENGTH_OFFSET, true) / ticksPerBeat,
            pitch: record.getUint16(NOTE_PITCH_OFFSET, true),
        });
    }

    return notes;
}

// The header events that come before the note list vary between FL Studio versions, and
// some of them don't follow the usual ID-to-size convention. The note list is always the
// last event in the chunk, though, so we look for one that ends exactly where it does.
function findNoteList(reader: ByteReader, end: number): Uint8Array {
    for (let start = reader.offset; start < end; start++) {
        if (reader.bytes[start] !== NOTE_LIST_EVENT)
            continue;

        reader.offset = start + 1;
        const size = reader.varintLittleEndian();
        const endsWithChunk = reader.offset + size === end;

        if (endsWithChunk && size % NOTE_RECORD_SIZE === 0) {
            return reader.take(size);
        }
    }

    throw new UnreadableFileError("This FL Studio score has no notes.");
}
