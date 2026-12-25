export class ByteReader {
    readonly bytes: Uint8Array;
    readonly #view: DataView;
    offset = 0;

    constructor(bytes: Uint8Array) {
        this.bytes = bytes;
        this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }

    get done(): boolean {
        return this.offset >= this.bytes.length;
    }

    ascii(length: number): string {
        return String.fromCharCode(...this.take(length));
    }

    take(length: number): Uint8Array {
        const slice = this.bytes.subarray(this.offset, this.offset + length);
        this.offset += length;
        return slice;
    }

    u8(): number {
        return this.bytes[this.offset++];
    }

    u16be(): number {
        const value = this.#view.getUint16(this.offset);
        this.offset += 2;
        return value;
    }

    u16le(): number {
        const value = this.#view.getUint16(this.offset, true);
        this.offset += 2;
        return value;
    }

    u32be(): number {
        const value = this.#view.getUint32(this.offset);
        this.offset += 4;
        return value;
    }

    u32le(): number {
        const value = this.#view.getUint32(this.offset, true);
        this.offset += 4;
        return value;
    }

    varintBigEndian(): number {
        let value = 0;
        let byte: number;

        do {
            byte = this.u8();
            value = (value << 7) | (byte & 0x7f);
        } while (byte & 0x80);

        return value;
    }

    varintLittleEndian(): number {
        let value = 0;
        let shift = 0;
        let byte: number;

        do {
            byte = this.u8();
            value |= (byte & 0x7f) << shift;
            shift += 7;
        } while (byte & 0x80);

        return value;
    }
}
