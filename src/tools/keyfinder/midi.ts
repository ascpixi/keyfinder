import { ByteReader } from "./bytes.ts";
import type { Note } from "./notes.ts";

const DRUM_CHANNEL = 9;
const PITCHES_PER_CHANNEL = 128;
const META_EVENT = 0xff;
const SYSEX_EVENT = 0xf0;
const SYSEX_CONTINUATION = 0xf7;
const NOTE_OFF = 0x8;
const NOTE_ON = 0x9;
const PROGRAM_CHANGE = 0xc;
const CHANNEL_PRESSURE = 0xd;

const HEADER_LENGTH_OFFSET = 4;

// The MThd chunk holds a magic, the header length, the format and the track count, and
// then the ticks per beat.
const TICKS_PER_BEAT_OFFSET = 12;

export function readMidi(bytes: Uint8Array): Note[] {
    const reader = new ByteReader(bytes);
    reader.offset = HEADER_LENGTH_OFFSET;
    const headerEnd = reader.u32be() + reader.offset;

    reader.offset = TICKS_PER_BEAT_OFFSET;
    const ticksPerBeat = reader.u16be();

    reader.offset = headerEnd;
    const notes: Note[] = [];

    while (!reader.done) {
        const type = reader.ascii(4);
        const length = reader.u32be();
        const chunk = reader.take(length);

        if (type === "MTrk") {
            notes.push(...readTrack(new ByteReader(chunk), ticksPerBeat));
        }
    }

    return notes;
}

function readTrack(reader: ByteReader, ticksPerBeat: number): Note[] {
    const notes: Note[] = [];
    const sounding = new Map<number, Note[]>();
    let time = 0;
    let status = 0;

    while (!reader.done) {
        time += reader.varintBigEndian() / ticksPerBeat;

        if (reader.bytes[reader.offset] & 0x80) {
            status = reader.u8();
        }

        if (status === META_EVENT) {
            reader.u8();
            reader.take(reader.varintBigEndian());
            continue;
        }

        if (status === SYSEX_EVENT || status === SYSEX_CONTINUATION) {
            reader.take(reader.varintBigEndian());
            continue;
        }

        const kind = status >> 4;
        const channel = status & 0x0f;

        if (kind === PROGRAM_CHANGE || kind === CHANNEL_PRESSURE) {
            reader.u8();
            continue;
        }

        const pitch = reader.u8();
        const velocity = reader.u8();
        const isNoteEvent = kind === NOTE_OFF || kind === NOTE_ON;

        if (channel === DRUM_CHANNEL || !isNoteEvent)
            continue;

        const slot = channel * PITCHES_PER_CHANNEL + pitch;

        if (kind === NOTE_ON && velocity > 0) {
            const note = { pitch, start: time, length: 0 };
            notes.push(note);
            sounding.set(slot, [...(sounding.get(slot) ?? []), note]);
            continue;
        }

        const note = sounding.get(slot)?.shift();

        if (note) {
            note.length = time - note.start;
        }
    }

    return notes;
}
