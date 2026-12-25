import { clamp } from "../../util.ts";
import { BEATS_PER_BAR, BLACK_KEYS, endOf, OCTAVE, pitchClassOf, type Note } from "./notes.ts";

export interface Marker {
    start: number;
    end?: number;
    label: string;
    tones?: number[];
}

export interface Highlight {
    pitchClasses: number[];
    start?: number;
    end?: number;
}

interface Layout {
    lowest: number;
    highest: number;
    rowHeight: number;
    beats: number;
    width: number;
    height: number;
}

const KEYBOARD_WIDTH = 34;
const BLACK_KEY_WIDTH = 18;
const TARGET_HEIGHT = 168;
const MAX_ROW_HEIGHT = 8;
const MIN_ROWS = 13;
const MIN_LABEL_SPACING = 24;
const LABEL_GAP = 4;
const MIN_NOTE_WIDTH = 2;
const MIN_FILLED_ROW_HEIGHT = 3;
const MIN_SHADED_ROW_HEIGHT = 4;
const PITCH_CLASS_C = 0;
const PITCH_CLASS_F = 5;

const PALETTE_KEYS = [
    "row",
    "row-sharp",
    "row-highlight",
    "row-sharp-highlight",
    "row-chord",
    "row-sharp-chord",
    "grid",
    "bar",
    "octave",
    "note",
    "note-light",
    "note-outside",
    "outline",
    "white-key",
    "black-key",
    "key-edge",
    "marker",
] as const;

type Palette = Record<(typeof PALETTE_KEYS)[number], string>;

export class PianoRoll {
    readonly #root: HTMLElement;
    readonly #canvas: HTMLCanvasElement;
    readonly #labels: HTMLElement;
    #notes: Note[] = [];
    #markers: Marker[] = [];
    #highlight?: Highlight;

    constructor(root: HTMLElement) {
        this.#root = root;
        this.#canvas = root.querySelector("canvas")!;
        this.#labels = root.querySelector("[data-roll-labels]")!;
        new ResizeObserver(() => this.#draw()).observe(root);
    }

    show(notes: Note[], markers: Marker[]): void {
        this.#notes = notes;
        this.#markers = markers;
        this.#highlight = undefined;
        this.#draw();
    }

    highlight(highlight?: Highlight): void {
        this.#highlight = highlight;
        this.#draw();
    }

    #draw(): void {
        if (this.#notes.length === 0 || this.#root.clientWidth === 0)
            return;

        const layout = this.#layout();
        const context = this.#canvas.getContext("2d")!;
        const palette = this.#palette();

        this.#canvas.width = layout.width;
        this.#canvas.height = layout.height;

        drawRows(context, layout, palette, this.#markers, this.#highlight);
        drawGrid(context, layout, palette);
        drawMarkers(context, layout, palette, this.#markers);
        drawNotes(context, layout, palette, this.#notes, this.#highlight);
        drawKeyboard(context, layout, palette);
        this.#placeLabels(layout);
    }

    #layout(): Layout {
        const pitches = this.#notes.map(note => note.pitch);
        const lowestNote = Math.min(...pitches) - 1;
        const highestNote = Math.max(...pitches) + 1;
        const missingRows = Math.max(MIN_ROWS - (highestNote - lowestNote + 1), 0);
        const lowest = lowestNote - Math.ceil(missingRows / 2);
        const highest = highestNote + Math.floor(missingRows / 2);
        const rows = highest - lowest + 1;
        const rowHeight = clamp(Math.floor(TARGET_HEIGHT / rows), 1, MAX_ROW_HEIGHT);

        const end = Math.max(...this.#notes.map(endOf));
        const bars = Math.max(Math.ceil(end / BEATS_PER_BAR), 1);

        return {
            lowest,
            highest,
            rowHeight,
            beats: bars * BEATS_PER_BAR,
            width: this.#root.clientWidth,
            height: rows * rowHeight,
        };
    }

    #palette(): Palette {
        const style = getComputedStyle(this.#root);

        const colors = PALETTE_KEYS.map(key => [
            key,
            style.getPropertyValue(`--roll-${key}`).trim(),
        ]);

        return Object.fromEntries(colors) as Palette;
    }

    #placeLabels(layout: Layout): void {
        const labels: HTMLElement[] = [];
        const bars = layout.beats / BEATS_PER_BAR;
        const barWidth = (layout.width - KEYBOARD_WIDTH) / bars;
        const barStep = Math.ceil(MIN_LABEL_SPACING / barWidth);

        for (let bar = 0; bar < bars; bar += barStep) {
            labels.push(label("bar", String(bar + 1), x(layout, bar * BEATS_PER_BAR)));
        }

        const markerLabels = this.#markers.map(marker =>
            label("marker", marker.label, x(layout, marker.start)),
        );

        for (let pitch = layout.lowest; pitch <= layout.highest; pitch++) {
            if (pitchClassOf(pitch) !== PITCH_CLASS_C)
                continue;

            const bottom = y(layout, pitch) + layout.rowHeight;
            labels.push(label("octave", `C${pitch / OCTAVE}`, 0, bottom));
        }

        this.#labels.replaceChildren(...labels, ...markerLabels);
        this.#root.toggleAttribute("data-has-markers", this.#markers.length > 0);
        hideOverlapping(markerLabels);
    }
}

function drawRows(
    context: CanvasRenderingContext2D,
    layout: Layout,
    palette: Palette,
    markers: Marker[],
    highlight?: Highlight,
): void {
    const gridWidth = layout.width - KEYBOARD_WIDTH;

    for (let pitch = layout.lowest; pitch <= layout.highest; pitch++) {
        const pitchClass = pitchClassOf(pitch);
        const sharp = BLACK_KEYS.has(pitchClass);
        const top = y(layout, pitch);

        context.fillStyle = sharp ? palette["row-sharp"] : palette.row;
        context.fillRect(KEYBOARD_WIDTH, top, gridWidth, layout.rowHeight);

        for (const marker of markers) {
            if (marker.tones?.includes(pitchClass)) {
                const left = x(layout, marker.start);
                const right = x(layout, marker.end ?? layout.beats);
                context.fillStyle = sharp ? palette["row-sharp-chord"] : palette["row-chord"];
                context.fillRect(left, top, right - left, layout.rowHeight);
            }
        }

        if (highlight?.pitchClasses.includes(pitchClass)) {
            const left = x(layout, highlight.start ?? 0);
            const right = x(layout, highlight.end ?? layout.beats);
            context.fillStyle = sharp ? palette["row-sharp-highlight"] : palette["row-highlight"];
            context.fillRect(left, top, right - left, layout.rowHeight);
        }

        if (pitchClass === PITCH_CLASS_C) {
            const bottomEdge = top + layout.rowHeight - 1;
            context.fillStyle = palette.octave;
            context.fillRect(KEYBOARD_WIDTH, bottomEdge, gridWidth, 1);
        }
    }
}

function drawGrid(
    context: CanvasRenderingContext2D,
    layout: Layout,
    palette: Palette,
): void {
    for (let beat = 0; beat <= layout.beats; beat++) {
        const left = Math.min(x(layout, beat), layout.width - 1);

        if (beat % BEATS_PER_BAR === 0) {
            context.fillStyle = palette.bar;
            context.fillRect(left, 0, 1, layout.height);
            continue;
        }

        context.fillStyle = palette.grid;

        for (let top = 0; top < layout.height; top += 2) {
            context.fillRect(left, top, 1, 1);
        }
    }
}

function drawMarkers(
    context: CanvasRenderingContext2D,
    layout: Layout,
    palette: Palette,
    markers: Marker[],
): void {
    context.fillStyle = palette.marker;

    for (const marker of markers) {
        const left = x(layout, marker.start);

        for (let top = 0; top < layout.height; top += 4) {
            context.fillRect(left, top, 1, 2);
        }
    }
}

function drawNotes(
    context: CanvasRenderingContext2D,
    layout: Layout,
    palette: Palette,
    notes: Note[],
    highlight?: Highlight,
): void {
    for (const note of notes) {
        const left = x(layout, note.start);
        const width = Math.max(x(layout, endOf(note)) - left, MIN_NOTE_WIDTH);
        const top = y(layout, note.pitch);
        const outside = highlight && isOutside(highlight, note);

        context.fillStyle = palette.outline;
        context.fillRect(left, top, width, layout.rowHeight);

        if (layout.rowHeight < MIN_FILLED_ROW_HEIGHT)
            continue;

        context.fillStyle = outside ? palette["note-outside"] : palette.note;
        context.fillRect(left + 1, top + 1, width - 2, layout.rowHeight - 2);

        if (layout.rowHeight >= MIN_SHADED_ROW_HEIGHT && !outside) {
            context.fillStyle = palette["note-light"];
            context.fillRect(left + 1, top + 1, width - 2, 1);
        }
    }
}

function drawKeyboard(
    context: CanvasRenderingContext2D,
    layout: Layout,
    palette: Palette,
): void {
    context.fillStyle = palette["white-key"];
    context.fillRect(0, 0, KEYBOARD_WIDTH, layout.height);

    for (let pitch = layout.lowest; pitch <= layout.highest; pitch++) {
        const top = y(layout, pitch);
        const pitchClass = pitchClassOf(pitch);

        if (BLACK_KEYS.has(pitchClass)) {
            context.fillStyle = palette["black-key"];
            context.fillRect(0, top, BLACK_KEY_WIDTH, layout.rowHeight);
        }

        // B-C and E-F are the only white keys that touch, so we only need an edge below C and F.
        if (pitchClass === PITCH_CLASS_C || pitchClass === PITCH_CLASS_F) {
            context.fillStyle = palette["key-edge"];
            context.fillRect(0, top + layout.rowHeight - 1, KEYBOARD_WIDTH, 1);
        }
    }

    context.fillStyle = palette.outline;
    context.fillRect(KEYBOARD_WIDTH - 1, 0, 1, layout.height);
}

function isOutside({ pitchClasses, start = 0, end = Infinity }: Highlight, note: Note): boolean {
    const covered = note.start >= start && note.start < end;

    return covered && !pitchClasses.includes(pitchClassOf(note.pitch));
}

function hideOverlapping(labels: HTMLElement[]): void {
    let right = -Infinity;

    for (const element of labels) {
        element.hidden = element.offsetLeft < right + LABEL_GAP;

        if (!element.hidden) {
            right = element.offsetLeft + element.offsetWidth;
        }
    }
}

function label(kind: string, text: string, left: number, top?: number): HTMLElement {
    const element = document.createElement("span");
    element.className = `piano-roll__label piano-roll__label--${kind}`;
    element.textContent = text;
    element.style.setProperty("--left", `${left}px`);

    if (top !== undefined) {
        element.style.setProperty("--top", `${top}px`);
    }

    return element;
}

function x(layout: Layout, beat: number): number {
    const gridWidth = layout.width - KEYBOARD_WIDTH;

    return KEYBOARD_WIDTH + Math.round((beat * gridWidth) / layout.beats);
}

function y(layout: Layout, pitch: number): number {
    return (layout.highest - pitch) * layout.rowHeight;
}
