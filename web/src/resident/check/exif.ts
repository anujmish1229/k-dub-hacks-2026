// Where and when a photo was taken, from its own EXIF (JPEG only): GPS latitude/longitude and DateTimeOriginal.
// Many phones strip the location when a photo is picked in a browser, so this often finds nothing; the check then
// asks the person to use their location or tap the map. Read on the phone; nothing is uploaded.

export type PhotoMeta = { at: [number, number] | null; takenAt: string | null };

export async function readPhotoMeta(file: File): Promise<PhotoMeta> {
  try {
    const buf = await file.slice(0, 256 * 1024).arrayBuffer();
    return parse(new DataView(buf));
  } catch {
    return { at: null, takenAt: null };
  }
}

function parse(v: DataView): PhotoMeta {
  const none = { at: null, takenAt: null };
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return none; // not a JPEG
  let o = 2;
  while (o + 4 < v.byteLength) {
    const marker = v.getUint16(o);
    const len = v.getUint16(o + 2);
    if (marker === 0xffe1 && v.getUint32(o + 4) === 0x45786966) return tiff(v, o + 10); // "Exif"
    if ((marker & 0xff00) !== 0xff00) break;
    o += 2 + len;
  }
  return none;
}

function tiff(v: DataView, start: number): PhotoMeta {
  const little = v.getUint16(start) === 0x4949;
  const u16 = (p: number) => v.getUint16(p, little);
  const u32 = (p: number) => v.getUint32(p, little);
  const ifd = (p: number) => {
    const n = u16(p);
    const out = new Map<number, { type: number; count: number; at: number }>();
    for (let k = 0; k < n; k++) {
      const e = p + 2 + k * 12;
      if (e + 12 > v.byteLength) break;
      out.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 });
    }
    return out;
  };
  const value = (t: { type: number; count: number; at: number }) => {
    // values over 4 bytes sit at an offset from the TIFF header
    const size = t.type === 5 ? 8 * t.count : t.type === 2 ? t.count : 0;
    return size > 4 ? start + u32(t.at) : t.at;
  };
  const rationals = (t: { type: number; count: number; at: number }) => {
    const p = value(t);
    return Array.from({ length: t.count }, (_, i) => u32(p + i * 8) / Math.max(1, u32(p + i * 8 + 4)));
  };
  const text = (t: { type: number; count: number; at: number }) => {
    const p = value(t);
    let s = "";
    for (let i = 0; i < t.count - 1 && p + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(p + i));
    return s;
  };
  const ifd0 = ifd(start + u32(start + 4));
  let takenAt: string | null = null;
  const exifPtr = ifd0.get(0x8769);
  if (exifPtr) {
    const ex = ifd(start + u32(exifPtr.at));
    const d = ex.get(0x9003) ?? ex.get(0x9004);
    if (d) {
      const m = text(d).match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/);
      if (m) takenAt = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
    }
  }
  let at: [number, number] | null = null;
  const gpsPtr = ifd0.get(0x8825);
  if (gpsPtr) {
    const g = ifd(start + u32(gpsPtr.at));
    const latRef = g.get(1), lat = g.get(2), lonRef = g.get(3), lon = g.get(4);
    if (lat && lon) {
      const dms = (x: number[]) => x[0] + x[1] / 60 + x[2] / 3600;
      let la = dms(rationals(lat)), lo = dms(rationals(lon));
      if (latRef && String.fromCharCode(v.getUint8(latRef.at)) === "S") la = -la;
      if (lonRef && String.fromCharCode(v.getUint8(lonRef.at)) === "W") lo = -lo;
      if (Number.isFinite(la) && Number.isFinite(lo) && (la || lo)) at = [lo, la];
    }
  }
  return { at, takenAt };
}
